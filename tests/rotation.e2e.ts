import { expect, test, type Page } from '@playwright/test'

const rotation = (page: Page) => page.getByRole('button', { name: 'Auto-rotate', exact: true })
const settings = (page: Page) => page.getByRole('button', { name: 'Settings', exact: true })
const motion = (page: Page) => page.getByRole('switch', { name: 'Motion and auto-rotation' })
const atmosphere = (page: Page) => page.getByRole('switch', { name: 'Atmospheric effects' })

async function openGlobe(page: Page, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  await page.emulateMedia({ reducedMotion })
  await page.goto('/')
  await expect(page.locator('.earth-host canvas[tabindex]')).toBeVisible()
  await expect(page.locator('.earth-host .loading')).toHaveCount(0)
}

async function inspectCity(page: Page) {
  await page.getByRole('button', { name: 'Search cities' }).click()
  const search = page.getByRole('combobox', { name: 'City or country' })
  await search.fill('Dubai')
  await search.press('Enter')
  await expect(page.locator('.city-column')).toContainText('Dubai')
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Close panel' }).click()
  await expect(page.locator('.city-column')).toHaveCount(0)
}

test('city focus temporarily pauses automatic rotation and preserves a manual stop', async ({ page }) => {
  await openGlobe(page)
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'true')
  await inspectCity(page)
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'true')

  await rotation(page).click()
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await inspectCity(page)
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await rotation(page).click()
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'true')
})

test('reduced motion starts with rotation off and stays off after city focus', async ({ page }) => {
  await openGlobe(page, 'reduce')
  await expect(rotation(page)).toBeDisabled()
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await inspectCity(page)
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await settings(page).click()
  await expect(motion(page)).not.toBeChecked()
})

test('motion and atmospheric effects are independent preferences that survive reload', async ({ page }) => {
  await openGlobe(page)
  await settings(page).click()
  await expect(atmosphere(page)).toBeChecked()
  await atmosphere(page).click()
  await expect(atmosphere(page)).not.toBeChecked()
  await expect(motion(page)).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'true')

  await settings(page).click()
  await motion(page).click()
  await expect(motion(page)).not.toBeChecked()
  await page.keyboard.press('Escape')
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(rotation(page)).toBeDisabled()

  await page.reload()
  await expect(rotation(page)).toBeDisabled()
  await expect(rotation(page)).toHaveAttribute('aria-pressed', 'false')
  await settings(page).click()
  await expect(atmosphere(page)).not.toBeChecked()
  await expect(motion(page)).not.toBeChecked()
})
