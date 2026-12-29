import { expect, test, type Page } from '@playwright/test'

// Sample the view sent to the renderer. Clouds, light pulses and moving
// prayer fronts can change screenshots even when the camera is stuck.
async function camera(page: Page) {
  return page.locator('.earth-host canvas:not([tabindex])').evaluate((canvas: HTMLCanvasElement) => {
    const gl = canvas.getContext('webgl2')
    if (!gl) throw new Error('The camera tests require WebGL 2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const uniform = (name: string) => gl.getUniform(program, gl.getUniformLocation(program, name)!)
    const [x, y, z] = uniform('view')
    return {
      longitude: (Math.atan2(x, z) * 180) / Math.PI,
      latitude: (Math.asin(y) * 180) / Math.PI,
      radius: Number(uniform('radius')),
    }
  })
}

async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-29T10:39:00Z'))
  await page.goto('/')
  await expect.poll(async () => (await camera(page)).radius).toBeGreaterThan(0)
  return page.locator('.earth-host canvas[tabindex]')
}

test('land rotates east on launch while the UTC clock is fixed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page)
  const start = await camera(page)
  await expect.poll(async () => (await camera(page)).longitude - start.longitude).toBeLessThan(-0.5)
  expect((await camera(page)).latitude).toBeCloseTo(start.latitude, 2)
})

test('drag and zoom move the camera, and recenter restores the overview', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const globe = await open(page)
  const initial = await camera(page)
  const box = (await globe.boundingBox())!
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 90, y + 30, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => (await camera(page)).longitude).toBeLessThan(initial.longitude - 10)
  expect((await camera(page)).latitude).toBeGreaterThan(initial.latitude + 3)
  await expect(page.locator('.city-column')).toHaveCount(0)
  await page.getByLabel('Zoom in', { exact: true }).click()
  await expect.poll(async () => (await camera(page)).radius).toBeGreaterThan(initial.radius * 1.2)
  await page.getByLabel('Recenter', { exact: true }).click()
  await expect.poll(() => camera(page)).toEqual(initial)
})

test('city focus centers the hovered marker and Home restores it after keyboard panning', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const globe = await open(page)
  await page.getByLabel('Search cities').click()
  const input = page.getByRole('combobox', { name: 'City or country' })
  await input.fill('Dubai')
  await input.press('Enter')
  await expect.poll(async () => (await camera(page)).longitude).toBeCloseTo(55.31, 1)
  await globe.hover()
  await expect(page.locator('.tooltip')).toContainText('Dubai')
  await globe.press('ArrowRight')
  await expect.poll(async () => (await camera(page)).longitude).toBeCloseTo(65.31, 1)
  await expect(page.locator('.tooltip')).toHaveCount(0)
  await globe.press('Home')
  await expect.poll(async () => (await camera(page)).longitude).toBeCloseTo(55.31, 1)
})

test.describe('phone gestures', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

  test('spreading two fingers zooms without selecting a city', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Dispatching multi-touch gestures requires Chromium CDP')
    const globe = await open(page)
    const box = (await globe.boundingBox())!
    const initial = await camera(page)
    const session = await page.context().newCDPSession(page)
    const fingers = (distance: number) =>
      [-1, 1].map((side, id) => ({
        id,
        x: box.x + box.width / 2 + side * distance,
        y: box.y + box.height / 2,
      }))
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(40) })
    for (const distance of [50, 65, 80]) {
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(distance) })
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await expect.poll(async () => (await camera(page)).radius).toBeGreaterThan(initial.radius * 1.9)
    await expect(page.locator('.city-column')).toHaveCount(0)
  })
})
