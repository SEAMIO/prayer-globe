import { expect, test, type Page } from '@playwright/test'

async function coordinates(page: Page, lat: string, lng: string) {
  await page.getByRole('button', { name: /use coordinates/i }).click()
  await page.getByLabel('Latitude', { exact: true }).fill(lat)
  await page.getByLabel('Longitude', { exact: true }).fill(lng)
}

test('mobile coordinates validate signed decimals and let the user correct the estimated time zone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.clock.setFixedTime(new Date('2026-12-29T10:39:00Z'))
  await page.goto('/')
  await page.getByRole('button', { name: 'Search cities' }).click()
  await coordinates(page, '91', '-181')
  const submit = page.getByRole('button', { name: 'Use location' })
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('latitude')
  await page.getByLabel('Latitude', { exact: true }).fill('25,2048')
  await expect(page.getByRole('alert')).toContainText('longitude')
  await page.getByLabel('Longitude', { exact: true }).fill('55.2708')
  await expect(page.getByRole('alert')).toHaveCount(0)
  const zone = page.getByRole('combobox', { name: 'Time zone' })
  await expect(zone).toHaveValue('Asia/Dubai')
  await page.getByRole('button', { name: 'East, switch to West' }).click()
  await expect(page.getByLabel('Longitude', { exact: true })).toHaveValue('-55.2708')
  await zone.selectOption('UTC')
  await page.getByLabel('Place name').fill('Ocean point')
  await submit.click()
  await expect(page.locator('.city-column')).toContainText('Ocean point')
  await expect(page.locator('.city-column')).toContainText('55.271°W')
  await expect(page.locator('.local')).toHaveText('10:39')
  await expect(page.locator('tbody tr')).toHaveCount(6)
})

test('comparison prevents duplicate coordinates across the date line', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Compare cities' }).click()
  await coordinates(page, '0', '180')
  const submit = page.getByRole('button', { name: 'Use location' })
  await submit.click()
  await coordinates(page, '0', '-180')
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('different point')
  await page.getByLabel('Longitude', { exact: true }).fill('-179')
  await submit.click()
  await expect(page.locator('.metrics')).toContainText('111 km')
  await expect(page.locator('tbody tr')).toHaveCount(6)
})
