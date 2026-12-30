import { expect, test, type Page } from '@playwright/test'

import { verifyControls } from './controls'

async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-29T10:39:00Z'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.feed-heading p')).toHaveText(/places in the last 5 min/, { timeout: 20000 })
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
}

test('globe and playback controls stay reachable across rotation and resizing', async ({ page }) => {
  await open(page)
  await expect(page.locator('.legend button')).toHaveCount(5)
  await verifyControls(
    page,
    'header button, .map-tools button, .legend button, footer :is(button, .track, select)',
  )
  await page.getByRole('button', { name: 'Cinematic mode' }).click()
  await expect(page.locator('.film-caption')).toBeVisible()
  await verifyControls(page, '.film button, .film select')
})

test('both prayer schedules remain readable when a phone rotates during comparison', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await open(page)
  await page.locator('.compare-button').click()
  for (const city of ['Dubai', 'Kathmandu']) {
    const input = page.getByRole('combobox', { name: 'City or country' })
    await input.fill(city)
    await input.press('Enter')
  }
  await expect(page.locator('.metrics')).toBeVisible()
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    const row = page.locator('tbody tr').last()
    await row.scrollIntoViewIfNeeded()
    await expect(row).toBeInViewport({ ratio: 0.98 })
    await expect(row.locator('td')).toHaveCount(2)
  }
  await page.getByRole('button', { name: 'Close panel' }).click()
  await expect(page.locator('.feed-heading')).toBeVisible()
})

test.describe('UTC timeline', () => {
  test.use({ hasTouch: true })

  test('touch, mouse and keyboard seek to the same hours and day boundaries', async ({ page }) => {
    await open(page)
    const slider = page.getByRole('slider', { name: 'Time of day in UTC' })
    const track = page.locator('.track')
    const bounds = () =>
      track.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        return { left: rect.left, width: rect.width, y: rect.top + rect.height / 2 }
      })

    const desktop = await bounds()
    await page.mouse.move(desktop.left + desktop.width * 0.75, desktop.y)
    await expect(page.locator('.time-preview')).toHaveText('18:00 UTC')
    await page.mouse.down()
    await expect(slider).toHaveValue('1080')
    await page.mouse.move(desktop.left - 8, desktop.y - 30)
    await page.mouse.up()
    await expect(slider).toHaveValue('0')
    await slider.press('End')
    await expect(slider).toHaveValue('1439')
    await slider.press('Home')
    await expect(slider).toHaveValue('0')

    await page.setViewportSize({ width: 390, height: 844 })
    const phone = await bounds()
    await page.touchscreen.tap(phone.left + phone.width / 4, phone.y)
    await expect(slider).toHaveValue('360')
    // The centered 00:00 and 24:00 labels overhang the ends of the rail.
    await page.touchscreen.tap(phone.left - 8, phone.y + 12)
    await expect(slider).toHaveValue('0')
    await page.touchscreen.tap(phone.left + phone.width + 8, phone.y + 12)
    await expect(slider).toHaveValue('1439')
    await expect(slider).toHaveAttribute('aria-valuetext', '23:59:00 UTC')
  })
})
