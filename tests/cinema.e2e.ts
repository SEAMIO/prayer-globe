import { expect, test, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const city = (page: Page) => page.locator('.film-caption h1')
async function start(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-29T13:15:00Z'))
  await page.goto('/')
  await expect(page.locator('.earth-host canvas')).toHaveCount(2, { timeout: 20000 })
  await button(page, 'Cinematic mode').click()
}

test('the sunset tour shows calculated local times, pans, advances, pauses and restores the globe', async ({
  page,
}) => {
  // Allow extra time for software rendering on CI.
  test.setTimeout(150000)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await start(page)
  await expect(city(page)).toHaveText('Dubai')
  await expect(page.locator('.film-country')).toHaveText('United Arab Emirates')
  await expect(page.locator('.film-local')).toContainText('Maghrib')
  await expect(page.locator('time')).toHaveText('17:39')
  const next = await page.locator('.film-next strong').innerText()
  await expect(city(page)).toHaveText(next, { timeout: 90000 })
  await button(page, 'Pause tour').click()
  const bar = page.locator('.film-line div')
  const paused = await bar.getAttribute('style')
  await page.waitForTimeout(550)
  expect(await bar.getAttribute('style')).toBe(paused)
  await button(page, 'Previous city').click()
  await expect(city(page)).toHaveText('Dubai')
  await button(page, 'Next city').click()
  await expect(city(page)).toHaveText(next)
  await button(page, 'Resume tour').click()
  await expect.poll(() => bar.getAttribute('style')).not.toBe('transform: scaleX(0);')
  await button(page, 'Exit cinematic mode').click()
  await expect(button(page, 'Cinematic mode')).toBeFocused()
  await expect(page.getByRole('heading')).toHaveText('Adhan now')
  await expect(button(page, 'Auto-rotate')).toHaveAttribute('aria-pressed', 'true')
})

test('mobile tour supports prayer changes, shortcuts and a return to the selected time and filter', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 667 })
  await start(page)
  await page.keyboard.press('Escape')
  await button(page, 'Fajr').click()
  const slider = page.getByRole('slider')
  await slider.press('Home')
  await button(page, 'Cinematic mode').click()
  const picker = page.getByLabel('Cinematic prayer')
  await expect(picker).toHaveValue('Fajr')
  await button(page, 'Pause tour').click()
  const before = await city(page).innerText()
  await page.keyboard.press('ArrowRight')
  await expect(city(page)).not.toHaveText(before)
  await page.keyboard.press('ArrowLeft')
  await expect(city(page)).toHaveText(before)
  for (const prayer of ['Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Fajr']) {
    await picker.selectOption(prayer)
    await expect(page.locator('.film-local')).toContainText(prayer)
    await expect(page.locator('time')).toHaveText(/\d\d:\d\d/)
    await expect(city(page)).toBeInViewport()
    await expect(button(page, 'Exit cinematic mode')).toBeInViewport()
  }
  await page.keyboard.press('Escape')
  await expect(slider).toHaveValue('0')
  await expect(button(page, 'Fajr')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Auto-rotate')).toBeDisabled()
})

test('the tour keeps its pace when the renderer drops frames', async ({ page }) => {
  // Each fast-forward delivers a single delayed animation frame.
  await page.clock.install({ time: new Date('2026-12-29T13:14:00Z') })
  await page.clock.pauseAt(new Date('2026-12-29T13:14:30Z'))
  await start(page)
  const bar = page.locator('.film-line div')
  await page.clock.fastForward(100)
  await expect(bar).toHaveAttribute('style', 'transform: scaleX(0);')
  const next = await page.locator('.film-next strong').innerText()
  for (let frame = 0; frame < 18; frame++) await page.clock.fastForward(500)
  await expect(city(page)).toHaveText(next)
})
