import { test, expect, type Page } from '@playwright/test'

async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-29T10:39:00Z'))
  await page.goto('/')
  await expect(page.locator('.earth-host canvas')).toHaveCount(2)
  await expect(page.locator('.legend button')).toHaveCount(5)
}

async function choose(page: Page, city: string) {
  const box = page.getByRole('combobox', { name: 'City or country' })
  await box.fill(city)
  await box.press('Enter')
}

test('compare, swap, edit and clear a pair', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Compare cities' }).click()
  await choose(page, 'Dubai')
  await expect(page.getByRole('heading', { name: 'Select second city' })).toBeVisible()
  await expect(page.getByRole('option', { name: /Dubai/ })).toHaveCount(0)
  await choose(page, 'London')
  const metrics = page.locator('.metrics')
  await expect(metrics).toContainText('5,486 km')
  await expect(metrics).toContainText('4h behind')
  await expect(page.locator('tbody tr')).toHaveCount(6)
  await expect(page.locator('tbody tr').first()).toContainText('05:41')
  await page.getByLabel('Swap cities').click()
  await expect(metrics).toContainText('4h ahead')
  await expect(metrics).toContainText('5,486 km')
  await page.locator('.city-column').first().click()
  await choose(page, 'Abu Dhabi')
  await expect(metrics).toContainText('Same time')
  await page.getByLabel('Close panel').click()
  await expect(page.getByRole('heading', { name: 'Adhan now' })).toBeVisible()
})

test('scrub, replay and return to the live clock', async ({ page }) => {
  await open(page)
  const track = page.getByLabel('Time of day in UTC')
  await track.press('Home')
  await expect(track).toHaveValue('0')
  await page.getByRole('button', { name: 'Maghrib', exact: true }).click()
  await expect(page.getByRole('heading')).toHaveText('Maghrib preview')
  await page.getByLabel('Playback speed').selectOption('3600')
  await page.getByLabel('Play a day').click()
  await expect(track).not.toHaveValue('0')
  await page.getByLabel('Pause').click()
  await page.getByRole('button', { name: 'Go live' }).click()
  await expect(track).toHaveValue('639')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading')).toHaveText('Adhan now')
})

test('mobile search, no result, Arabic alias, comparison and local preferences', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await open(page)
  await page.getByLabel('Search cities').click()
  await page.getByRole('combobox', { name: 'City or country' }).fill('!zzznotacity')
  await expect(page.getByText(/No matching city/)).toBeVisible()
  await choose(page, 'مكة')
  await expect(page.locator('.city-column')).toContainText('Makkah')
  await page.getByText('Compare with another city').click()
  await choose(page, 'Jakarta')
  await page.getByLabel('Swap cities').click()
  await expect(page.getByRole('heading', { name: 'Compare cities' })).toBeInViewport()
  await page.getByLabel('Settings', { exact: true }).click()
  await page.getByRole('switch', { name: 'Distance in miles' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.metrics')).toContainText('mi')
  await page.getByLabel('Collapse panel').click()
  await expect(page.getByLabel('Expand panel')).toBeVisible()
  await page.reload()
  await page.getByLabel('Settings', { exact: true }).click()
  await expect(page.getByRole('switch', { name: 'Distance in miles' })).toBeChecked()
})

test('the software globe still supports clicking cities without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype
    const original = proto.getContext
    proto.getContext = function (this: HTMLCanvasElement, name: string, ...args: unknown[]) {
      return name === 'webgl2' ? null : Reflect.apply(original, this, [name, ...args])
    } as typeof proto.getContext
  })
  await open(page)
  await page.getByRole('button', { name: 'Focus mode' }).click()
  await expect(page.locator('aside')).toHaveCount(0)
  await page.getByRole('button', { name: 'Exit focus mode' }).click()
  await page.getByLabel('Search cities').click()
  await choose(page, 'Dubai')
  const canvas = page.locator('.earth-host canvas[tabindex]')
  await expect(async () => {
    await canvas.hover()
    await expect(page.locator('.tooltip')).toContainText('Dubai', { timeout: 500 })
  }).toPass({ timeout: 5000 })
  await canvas.click()
  await expect(page.locator('.city-column')).toContainText('Dubai')
})
