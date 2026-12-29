import { test, expect } from '@playwright/test'
test('required credentials', async ({ page }) => {
  await page.goto(process.env.DASHBOARD_URL || 'http://localhost:3000')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.locator('input:invalid')).toHaveCount(2)
})
for (const width of [390, 1440]) {
  test('live views ' + width, async ({ page }) => {
    test.skip(!process.env.ADMIN_PASSWORD, 'Authenticated checks require ADMIN_PASSWORD')
    await page.setViewportSize({ width, height: 900 })
    await page.goto(process.env.DASHBOARD_URL || 'http://localhost:3000')
    await page.getByLabel('Username').fill('admin')
    await page.getByLabel('Password').fill(process.env.ADMIN_PASSWORD!)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.locator('h1')).toHaveText('Overview')
    if (page.viewportSize()!.width <= 830)
      await page.getByRole('button', { name: 'Toggle navigation' }).click()
    await page.getByRole('link', { name: 'Incidents' }).click()
    await expect(page.locator('h1')).toHaveText('Incidents')
    await expect(page.getByText('History page 1')).toBeVisible()
  })
}
