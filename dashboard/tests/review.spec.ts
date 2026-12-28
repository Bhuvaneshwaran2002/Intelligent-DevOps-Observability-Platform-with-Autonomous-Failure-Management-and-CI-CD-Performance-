import { test, expect } from '@playwright/test'
test('review production build against live services', async ({ page }) => {
  test.skip(!process.env.ADMIN_PASSWORD, 'Authenticated checks require ADMIN_PASSWORD')
  test.setTimeout(240000)
  await page.goto(process.env.DASHBOARD_URL || 'http://localhost:3000')
  await page.getByLabel('Username').fill('admin')
  await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('h1')).toHaveText('Overview')
  await page.getByText('Auto · 20s').click()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.name))
  for (const name of [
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
    'Overview',
  ]) {
    if (page.viewportSize()!.width <= 830)
      await page.getByRole('button', { name: 'Toggle navigation' }).click()
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.locator('article')).toHaveAttribute('aria-busy', 'false', { timeout: 25000 })
    await expect(page.locator('.animate-spin')).toHaveCount(0, { timeout: 25000 })
    const code = await page.getByRole('alert').count()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
    console.log(name, code ? 'alert' : 'loaded', overflow ? 'overflow' : 'fits')
    expect.soft(code, name).toEqual(0)
    expect.soft(overflow, name).toBe(false)
    if (name === 'Settings') {
      const action = page.getByLabel('Action', { exact: true })
      await expect(action).toBeVisible()
      const saved = page.getByRole('heading', { name: /^Saved policy/ })
      await expect.soft(saved).toContainText(' / ' + await action.inputValue())
    }
    if (name === 'Reports') {
      const download = page.waitForEvent('download')
      await page.getByText('CSV ↓').first().click()
      expect((await download).suggestedFilename()).toMatch(/csv$/)
      const pdf = await page.pdf({ landscape: true })
      expect(pdf.length).toBeGreaterThan(1000)
      console.log('CSV and PDF', pdf.length)
    }
    if (
      process.env.LAB_SCREENSHOTS &&
      ['Overview', 'Service Health', 'Settings', 'Reports'].includes(name)
    ) {
      await page.screenshot({ path: '../docs/screenshots/' + name.replaceAll(' ', '-') + '.png' })
    }
  }
  expect(errors).toEqual([])
})
