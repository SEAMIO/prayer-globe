import { expect, type Page } from '@playwright/test'

const screens = [
  [280, 653],
  [320, 480],
  [320, 568],
  [480, 320],
  [568, 320],
  [390, 844],
  [801, 597],
  [844, 390],
  [640, 640],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1920, 741],
  [2560, 1080],
]

// Clipped controls can still pass toBeVisible(). Check the actual hit target
// after each resize, without auto-scrolling the page to reveal the control.
export async function verifyControls(page: Page, selector: string) {
  for (const [width, height] of screens) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          page.locator(selector).evaluateAll((elements) => {
            const issues: string[] = []
            const box = document.querySelector('.earth-host')!.getBoundingClientRect()
            if (Math.min(box.width, box.height) < 120) issues.push('globe too small')
            if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow')
            const track = document.querySelector('.track')?.getBoundingClientRect()
            let lastTick = 0
            for (const tick of Array.from(document.querySelectorAll('.time-mark span'))) {
              const mark = tick.getBoundingClientRect()
              if (!mark.width) continue
              if (mark.left < lastTick || mark.right > innerWidth || mark.bottom > innerHeight + 1)
                issues.push(tick.textContent + ' overlaps or falls outside the timeline')
              if (track) {
                const hour = Number(tick.textContent?.slice(0, 2))
                const expected = track.left + (hour / 24) * track.width
                if (Math.abs(mark.left + mark.width / 2 - expected) > 0.5)
                  issues.push(tick.textContent + ' is not centered over its exact hour')
              }
              lastTick = mark.right
            }
            for (const el of elements) {
              const rect = el.getBoundingClientRect()
              if (!rect.width || !rect.height) continue
              const name = el.getAttribute('aria-label') ?? el.textContent?.trim()
              if (rect.left < -1 || rect.right > innerWidth + 1) issues.push(name + ' clipped')
              const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
              if (!el.contains(target)) issues.push(name + ' obscured')
            }
            return issues
          }),
        { message: `Visible and usable controls at ${width}×${height}` },
      )
      .toEqual([])
  }
}
