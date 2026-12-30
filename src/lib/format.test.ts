import { describe, expect, it } from 'vitest'
import { clock, date, duration, prayerName } from './format'

describe('language-specific display', () => {
  it('keeps the 24-hour value and changes the Arabic date and day period without cache leaks', () => {
    const t = Date.parse('2026-12-29T13:39:00Z')
    expect(clock(t, 'Asia/Dubai', false, true)).toBe('17:39')
    expect(clock(t, 'Asia/Dubai', true, true)).toMatch(/05:39.*م/)
    expect(date(t, 'Asia/Dubai', true)).toContain('ديسمبر')
    expect(date(t, 'Asia/Dubai', false)).toContain('Dec')
    expect(clock(t, 'Asia/Dubai')).toBe('17:39')
    expect(clock(NaN, 'Asia/Dubai', false, true)).toBe('—')
    expect(prayerName('Sunrise', true)).toBe('الشروق')
  })

  it.each([
    [1, 'دقيقة'],
    [2, 'دقيقتين'],
    [9, '9 دقائق'],
    [15, '15 دقيقة'],
    [60, 'ساعة'],
    [120, 'ساعتين'],
    [240, '4 ساعات'],
    [265, '4 ساعات و25 دقيقة'],
  ] as const)('formats a wait of %i minutes', (minutes, text) => {
    expect(duration(minutes, true)).toBe(text)
  })
})
