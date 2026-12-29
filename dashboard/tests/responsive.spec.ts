import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.afterEach(async ({ page }, info) => {
  if (process.env.SIGNAL_FAILURE_SCREENSHOTS === '1' && !page.isClosed() &&
      (info.status !== info.expectedStatus || (await page.pageErrors()).length)) {
    // Offline preview only. Mask forms and raw record details.
    await page.screenshot({
      path: 'ci-failures/preview-' + info.testId + '.png',
      mask: [page.locator('input, textarea, pre, code, details')],
    })
  }
  const uncaught = await page.pageErrors()
  expect(uncaught.map((error) => error.stack || error.message)).toEqual([])
})

// Local preview only. Adapt the archived episode to the API shape without
// changing measurements. Never forward a login, command or telemetry request.
const archive = '../docs/experiments/http-1/'
const json = (file: string) => JSON.parse(readFileSync(archive + file + '.json', 'utf8'))
const episode = json('evaluation')
const manifest = json('../../../ml-service/data/experiments/http-1/manifest')
const { models } = json('models')
const report = {
  ...manifest,
  episode,
  counts: episode.counts,
  sample_count: manifest.labelled_observation_windows,
  model: {
    algorithm: manifest.algorithm,
    training_source: manifest.model_source,
    training_samples: manifest.model_samples,
    fitted_samples: manifest.model_fitted_samples,
    calibration_samples: manifest.calibration_samples,
  },
  metrics: Object.fromEntries(
    ['accuracy', 'precision', 'recall', 'f1', 'false_positive_rate', 'false_negative_rate'].map((k) => [
      k,
      episode[k],
    ]),
  ),
  dataset: {
    labelled_observation_windows: manifest.labelled_observation_windows,
    provenance: {
      ...manifest,
      source: 'http-1 archive',
      episodes: 1,
      potentially_overlapping_windows: true,
      original_path: 'docs/experiments/http-1',
    },
  },
}
const [heading, ...lines] = readFileSync(archive + 'baseline.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
const points = lines.map((line) =>
  Object.fromEntries(line.split(',').map((v, i) => [heading.split(',')[i], i ? Number(v) : v])),
)
const samples = Object.fromEntries(points.map((p) => [p.service, p]))
const services = Object.keys(samples).map((name) => ({ name }))
const pages = [
  'Overview',
  'Service Health',
  'Infrastructure',
  'Metrics Explorer',
  'Log Explorer',
  'Distributed Tracing',
  'AI Predictions',
  'Incidents',
  'Root Cause Analysis',
  'Recovery',
  'CI/CD Analytics',
  'Failure Simulation',
  'Reports',
  'Settings',
]
const states = {
  '/ops/overview': { samples, services },
  '/ops/model': { models, evaluations: [{ service: episode.service, status: 'VALID', report }] },
  '/ops/github': { status: 'Unconfigured' },
  '/ops/history/recovery_policies': Object.entries(json('signals').modes).map(
    ([service, [mode, stopped]]) => ({
      service,
      mode,
      stopped,
      action: 'RESTART',
      threshold: 0.15,
      notifications: true,
    }),
  ),
  '/ops/history/root_cause_analyses': [
    {
      service: episode.service,
      created: episode.analysis_at,
      detail: { ranked: episode.rca, metrics: { http500: episode.http500, http200: episode.http200 } },
    },
  ],
  '/ops/history/experiment_results': [
    {
      id: episode.trial,
      service: episode.service,
      created: episode.started,
      detected: episode.detected,
      recovered: episode.resolved,
    },
  ],
}
async function mockPreview(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== 'http://127.0.0.1:4173') return route.abort()
    if (url.pathname === '/users/login')
      return route.fulfill({ json: { token: 'preview-only', role: 'Administrator' } })
    if (route.request().method() !== 'GET') return route.abort()
    if (url.pathname.startsWith('/ops/')) return route.fulfill({ json: states[url.pathname] ?? [] })
    return route.continue()
  })
}

test('stopped policies block approval and historical exports identify both versions', async ({ page }) => {
  await mockPreview(page)
  await page.route('**/ops/history/incidents?*', route => route.fulfill({json:[
    {id:7,service:'product-service',state:'RECOVERY_PENDING',created:'2026-12-17T12:00:00Z'},
  ]}))
  await page.route('**/ops/history/recovery_policies?*', route => route.fulfill({json:[
    {service:'product-service',stopped:true,mode:'DRY_RUN'},
  ]}))
  const active = '2026-12-17T15:20:40.876796+00:00'
  await page.route('**/ops/model', route => route.fulfill({json:{
    models, evaluations:[{service:'product-service',status:'MISMATCHED_MODEL_VERSION'}],
    historical_evaluations:[{service:'product-service',status:'VALID',active_version:active,report}],
  }}))
  await page.goto('/recovery')
  await page.getByLabel('Username').fill('preview')
  await page.getByLabel('Password').fill('preview-only')
  await page.getByRole('button',{name:'Sign in'}).click()
  await expect(page.getByRole('button',{name:'Approve'})).toBeDisabled()
  await expect(page.getByText('Service stop active',{exact:true})).toBeVisible()
  for(const name of ['AI Predictions','Reports']){
    await page.getByRole('link',{name,exact:true}).click()
    await expect(page.getByText(/Archived model only/)).toBeVisible()
    await expect(page.getByText(/different model version/)).toBeVisible()
    const event=page.waitForEvent('download')
    await page.getByText('Export historical CSV').click()
    const file=await event
    const csv=readFileSync((await file.path())!,'utf8')
    expect(csv).toContain(active)
    expect(csv).toContain(episode.version)
    expect(csv).toContain('Historical')
  }
})

// Simulate a transport that delivers the old response even after cancellation.
async function delayNextRequest(page: Page, path: string) {
  await page.evaluate((path) => {
    const original = window.fetch
    document.body.dataset.request = 'waiting'
    window.fetch = (input, options) => {
      if (input !== path) return original(input, options)
      window.fetch = original
      document.body.dataset.request = 'pending'
      options?.signal?.addEventListener('abort', () => {
        document.body.dataset.request = 'aborted'
      }, { once: true })
      return new Promise<Response>((resolve) => {
        window.addEventListener('release-response', () => {
          resolve(new Response('{}', { status: 401 }))
        }, { once: true })
      })
    }
  }, path)
}

test('superseded login, reads and signed-out actions cannot expire a newer session', async ({ page }) => {
  await mockPreview(page)
  await page.goto('/service-health')
  const body = page.locator('body')
  const login = page.getByRole('button', { name: 'Sign in' })
  async function signIn() {
    await page.getByLabel('Username').fill('preview')
    await page.getByLabel('Password').fill('preview-only')
    await login.click()
  }
  async function release() {
    await expect(body).toHaveAttribute('data-request', 'aborted')
    await page.evaluate(() => window.dispatchEvent(new Event('release-response')))
    await expect(page.locator('article')).toHaveAttribute('aria-busy', 'false')
    await expect(page.getByRole('alert')).toHaveCount(0)
  }
  await delayNextRequest(page, '/users/login')
  await signIn()
  await expect(body).toHaveAttribute('data-request', 'pending')
  await login.click()
  await expect(page.locator('article')).toHaveAttribute('aria-busy', 'false')
  await release()

  const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
  for (const target of [refresh, page.getByRole('link', { name: 'Recovery' })]) {
    await delayNextRequest(page, '/ops/overview')
    await refresh.click()
    await expect(body).toHaveAttribute('data-request', 'pending')
    await target.click()
    await release()
  }
  await delayNextRequest(page, '/ops/stop')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByText('Emergency stop all').click()
  await expect(body).toHaveAttribute('data-request', 'pending')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signIn()
  await expect(page.locator('h1')).toHaveText('Recovery')
  await release()
  await expect(page.getByText('Emergency stop all')).toBeVisible()
  await page.route('**/ops/overview', (route) => route.fulfill({ status: 401 }))
  await page.getByRole('link', { name: 'Service Health' }).click()
  await expect(login).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText('Session expired. Sign in again.')
})

test('Service Health renders partial telemetry and recovers from missing inventory', async ({ page }) => {
  await mockPreview(page)
  const lazyScripts: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (/^\/assets\/(charts|views|telemetry)-.*\.js$/.test(path)) lazyScripts.push(path)
  })
  let overview: object = {
    services: [{ name: 'product-service' }, { name: 'order-service' }, { name: 'user-service' }],
    samples: {
      'product-service': { up: 1, requests: 0, latency: 0.012, cpu: 0.25 },
      'order-service': { up: 0 },
    },
  }
  await page.route('**/ops/overview', (route) => route.fulfill({ json: overview }))
  await page.goto('/service-health')
  await page.getByLabel('Username').fill('preview')
  await page.getByLabel('Password').fill('preview-only')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Auto · 20s').click()
  const health = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Service health', level: 2 }) })
  await expect(health.locator('tbody tr').nth(0).locator('td')).toHaveText([
    'product-service', 'Up', '0.00 req/s', '—', '12.0 ms', '—', '—', '—',
  ])
  await expect(health.locator('tbody tr').nth(1)).toContainText('Down')
  await expect(health.locator('tbody tr').nth(2)).toContainText('Unknown')
  await expect(page.getByText('25.00%')).toBeVisible()
  const refresh = page.getByRole('button', { name: 'Refresh', exact: true })
  overview = {}
  await refresh.click()
  await expect(page.getByRole('alert')).toHaveText('Service inventory unavailable.')
  overview = { services: [] }
  await refresh.click()
  await expect(page.getByText('No services registered.')).toBeVisible()
  overview = { services: [{ name: 'payment-service' }] }
  await refresh.click()
  await expect(health.locator('tbody tr')).toContainText('Unknown')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(lazyScripts).toEqual([])
})

test('a failed lazy Overview chunk leaves navigation and reload available', async ({ page }) => {
  await mockPreview(page)
  let release!: () => void
  const gate = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/assets/views-*.js', async (route) => {
    await gate
    await route.abort()
  }, { times: 1 })
  async function login() {
    await page.getByLabel('Username').fill('preview')
    await page.getByLabel('Password').fill('preview-only')
    await page.getByRole('button', { name: 'Sign in' }).click()
  }
  await page.goto('/')
  await login()
  try {
    await expect(page.getByText('Loading view…')).toBeVisible()
    await expect(page.locator('h1')).toHaveText('Overview')
  } finally {
    release()
  }
  await expect(page.getByRole('alert')).toContainText('This view could not be displayed')
  await page.getByRole('link', { name: 'Service Health' }).click()
  await expect(page.getByRole('heading', { name: 'Runtime resources' })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('link', { name: 'Overview' }).click()
  await page.getByRole('button', { name: 'Reload dashboard' }).click()
  await login()
  await expect(page.locator('.cards').first()).toBeVisible()
})

for (const [width, height] of [
  [1920, 1080],
  [1366, 768],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test('archived evidence and empty states ' + width + 'x' + height, async ({ page }) => {
    test.setTimeout(150000)
    const errors: string[] = []
    const diagnostics: string[] = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      diagnostics.push('pageerror: ' + (e.stack || e.message))
    })
    page.on('console', (message) => {
      if (message.type() === 'error') diagnostics.push('console: ' + message.text())
    })
    page.on('requestfailed', (request) => {
      diagnostics.push('requestfailed: ' + request.url() + ' ' + request.failure()?.errorText)
    })
    page.on('response', (response) => {
      if (response.status() >= 400) diagnostics.push(response.status() + ' ' + response.url())
    })
    await page.setViewportSize({ width, height })
    let overviewCalls = 0
    await page.route('**/*', (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        path = url.pathname
      if (url.origin !== 'http://127.0.0.1:4173') {
        errors.push('External request')
        return route.abort()
      }
      if (path === '/users/login')
        return route.fulfill({ json: { token: 'preview-only', role: 'Administrator' } })
      if (request.method() !== 'GET') {
        errors.push('Unexpected write')
        return route.abort()
      }
      if (!path.startsWith('/ops/')) return route.continue()
      if (path === '/ops/overview') overviewCalls++
      if (path === '/ops/infra') return route.fulfill({ status: 500 })
      if (path === '/ops/explore' && url.searchParams.get('metric') === 'cpu')
        return route.fulfill({
          json: points
            .filter((p) => p.service === url.searchParams.get('service'))
            .map((p) => [p.captured, p.cpu]),
        })
      return route.fulfill({ json: states[path] ?? [] })
    })
    async function expectView(name: string) {
      try {
        await expect(page.locator('h1')).toHaveText(name)
        await expect(page.locator('article')).toHaveAttribute('aria-busy', 'false')
        await expect(page.getByText('Loading view…')).toHaveCount(0)
        await expect(page.getByRole('alert')).toHaveCount(0)
        expect(errors).toEqual([])
      } catch (error) {
        console.error({
          name,
          url: page.url(),
          dom: await page.evaluate(() => document.body.outerHTML.slice(0, 600)),
          diagnostics,
        })
        throw error
      }
    }
    // Exercise Promise-returning scrollTo even on engines where it returns void.
    // Leave the other viewport runs on the native implementation.
    if (width === 1920) {
      await page.addInitScript(() => {
        const scroll = window.scrollTo.bind(window)
        window.scrollTo = new Proxy(scroll, {
          apply(target, receiver, args) {
            return Promise.resolve(Reflect.apply(target, receiver, args))
          },
        })
      })
    }
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.locator('input:invalid')).toHaveCount(2)
    async function signIn() {
      await page.getByLabel('Username').fill('preview')
      await page.getByLabel('Password').fill('preview-only')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await page.getByText('Auto · 20s').click()
    }
    await signIn()
    const menu = page.getByRole('button', { name: 'Toggle navigation' })
    for (const name of pages) {
      if (name !== 'Overview') {
        if (name === 'Service Health') {
          await page.getByLabel('Filter records').fill('overview-only')
        }
        if (width <= 830) await menu.click()
        await page.getByRole('link', { name, exact: true }).click()
        if (name === 'Service Health') {
          diagnostics.push(await page.evaluate(() => JSON.stringify({
            url: location.href,
            heading: document.querySelector('h1')?.textContent,
            rootChildren: document.getElementById('root')?.childElementCount,
          })))
          await expect(page).toHaveURL('/service-health')
          await expect(page.getByLabel('Filter records')).toHaveValue('')
        }
      }
      await expectView(name)
      if (name === 'Overview') {
        await expect(page.locator('.cards').first()).toBeVisible()
        if (width <= 830) {
          await menu.click()
          await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused()
          await page.keyboard.press('Escape')
          await expect(menu).toHaveAttribute('aria-expanded', 'false')
        }
      }
      if (name === 'Service Health') {
        expect(overviewCalls).toBe(1)
        await expect(page.locator('article section tbody')).toHaveCount(3)
        await expect(page.locator('article section tbody').first().locator('tr')).toHaveCount(services.length)
      }
      if (name === 'Infrastructure') await expect(page.getByText(/HTTP 500/)).toBeVisible()
      if (name === 'Metrics Explorer')
        await expect(page.locator('.recharts-surface').first()).toBeVisible()
      if (name === 'Failure Simulation') {
        await page.getByLabel('Fault').selectOption('CRASH')
        await page.getByLabel('Seconds').fill('59')
        await expect(page.locator('input:invalid')).toHaveCount(1)
      }
      if (name === 'Settings') {
        await page.getByLabel('Error ratio').fill('1.01')
        await expect(page.locator('input[name=threshold]:invalid')).toHaveCount(1)
        await page.getByLabel('Error ratio').fill('0.15')
      }
      if (name === 'Recovery') {
        let confirmed = false
        page.once('dialog', async (d) => {
          confirmed = d.type() === 'confirm'
          await d.dismiss()
        })
        await page.getByText('Emergency stop all').click()
        expect(confirmed).toBe(true)
      }
      if (name === 'Reports') {
        await expect(page.getByText('3 · TP')).toBeVisible()
        const event = page.waitForEvent('download')
        await page.getByText('Export evaluation CSV').click()
        const file = await event
        expect(readFileSync((await file.path())!, 'utf8')).toContain('"tp","3"')
        await page.evaluate(() => {
          window.print = () => {
            document.body.dataset.print = 'requested'
          }
        })
        await page.getByText('Print / save PDF').click()
        await expect(page.locator('body')).toHaveAttribute('data-print', 'requested')
        expect((await page.pdf({ landscape: true })).length).toBeGreaterThan(1000)
      }
      expect.soft(await page.locator('body').innerText(), name).not.toMatch(/[Ââ�]/)
      expect
        .soft(
          await page
            .locator('th')
            .evaluateAll(
              (nodes) =>
                nodes.filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 1).length,
            ),
          name,
        )
        .toBe(0)
      expect
        .soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name)
        .toBeLessThanOrEqual(1)
      expect
        .soft(
          await page
            .locator('.tablebox')
            .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).length),
          name,
        )
        .toBe(0)
      if (
        process.env.LAB_SCREENSHOTS &&
        ['Overview', 'Service Health', 'Reports', 'Settings'].includes(name)
      ) {
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({
          path: '../docs/screenshots/phase4/' + width + '-' + name.replaceAll(' ', '-') + '.png',
          fullPage: name === 'Reports',
        })
      }
    }
    // Sessions live in memory. Reload each URL and verify that sign-in returns to it.
    async function reloadView(name: string) {
      const url = page.url()
      await page.reload()
      await expect(page).toHaveURL(url)
      await expect(page.locator('h1')).toHaveText('Signal')
      await signIn()
      await expect(page).toHaveURL(url)
      await expectView(name)
    }
    await reloadView('Settings')
    for (const name of pages.slice(0, -1).reverse()) {
      await page.goBack()
      await expectView(name)
      await reloadView(name)
    }
    for (const name of pages.slice(1)) {
      await page.goForward()
      await expectView(name)
    }
    expect(errors).toEqual([])
  })
}
