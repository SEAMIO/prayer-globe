import { expect, test } from '@playwright/test'

test('the world feed includes smaller places and can compare two namesakes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.setFixedTime(new Date('2026-12-29T10:39:00Z'))
  await page.goto('/')
  await expect(page.locator('.feed-heading p')).toHaveText(/[0-9],[0-9]{3} places in the last 5 min/, {
    timeout: 20000,
  })
  await page.getByRole('button', { name: 'View all', exact: true }).click()
  await expect(page.locator('dialog .feed li')).toHaveCount(50)
  await page.getByText('Show more places').click()
  await expect(page.locator('dialog .feed li')).toHaveCount(100)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Compare', exact: true }).click()
  const box = page.getByRole('combobox', { name: 'City or country' })
  for (const state of ['Illinois', 'Missouri']) {
    await box.fill('Springfield ' + state)
    await page
      .getByRole('option', { name: new RegExp('Springfield.*' + state) })
      .first()
      .click()
  }
  await expect(page.locator('.city-column').first()).toContainText('Illinois')
  await expect(page.locator('.city-column').last()).toContainText('Missouri')
  await expect(page.locator('.metrics')).toContainText(/\d{3} km/)
})

test('the starter atlas allows a failed fetch to be retried without a reload', async ({ page }) => {
  await page.route('**/data/world-*.bin', (route) => route.abort(), { times: 1 })
  await page.goto('/')
  await page.getByLabel('Search cities').click()
  await page.getByRole('button', { name: 'Retry download' }).click()
  await expect(page.locator('.search-options')).toContainText(/238,\d+ places/, { timeout: 20000 })
  const box = page.getByRole('combobox', { name: 'City or country' })
  await box.fill('Bollullos de la Mitacion')
  await box.press('Enter')
  await expect(page.locator('.city-column')).toContainText('Bollullos de la Mitación')
  await expect(page.locator('tbody tr')).toHaveCount(6)
})
