import { test, expect } from '@playwright/test'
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
for (const width of [390, 1440]) {
  test('live API navigation ' + width, async ({ page }) => {
    test.skip(!process.env.ADMIN_PASSWORD, 'Authenticated checks require ADMIN_PASSWORD')
    test.setTimeout(180000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height: 900 })
    await page.goto(process.env.DASHBOARD_URL || 'http://localhost:3000')
    await page.getByLabel('Username').fill('admin')
    await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD!)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Auto · 20s')).toBeVisible()
    await page.getByText('Auto · 20s').click()
    for (const name of pages.slice(1).concat('Overview')) {
      if (page.viewportSize()!.width <= 830)
        await page.getByRole('button', { name: 'Toggle navigation' }).click()
      await page.getByRole('link', { name, exact: true }).click()
      await expect(page.locator('h1')).toHaveText(name)
      await expect(page.locator('header')).toBeVisible()
      await expect(page.locator('article')).toHaveAttribute('aria-busy', 'false', { timeout: 25000 })
      await expect(page.locator('.animate-spin')).toHaveCount(0, { timeout: 15000 })
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
        true,
      )
    }
    expect(errors).toEqual([])
  })
}
