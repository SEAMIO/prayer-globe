import { describe, expect, it } from 'vitest'
import type { City } from '../data/cities'
import { nearbyEvents, nextPrayer, prayers, schedule, waveAt } from './prayers'
import { sunAt } from './solar'

function city(name: string, code: string, zone: string, lat: number, lng: number): City {
  return { id: name, name, country: code, code, zone, lat, lng }
}

const dubai = city('Dubai', 'AE', 'Asia/Dubai', 25.2048, 55.2708)
const newYork = city('New York', 'US', 'America/New_York', 40.7128, -74.006)
const apia = city('Apia', 'WS', 'Pacific/Apia', -13.83, -171.75)
const reykjavik = city('Reykjavík', 'IS', 'Atlantic/Reykjavik', 64.1466, -21.9426)
const tromso = city('Tromsø', 'NO', 'Europe/Oslo', 69.65, 18.96)

describe('city timetables', () => {
  it('uses MWL with standard Asr and separates sunrise from the five calls', () => {
    const times = schedule(dubai, Date.parse('2026-12-28T20:00Z'))
    expect(times.map(({ prayer }) => prayer)).toEqual(['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'])
    expect(times.map(({ time }) => time)).toEqual(
      ['01:42', '03:03', '08:22', '11:19', '13:38', '14:55'].map((t) => Date.parse(`2026-12-29T${t}Z`)),
    )
    expect(prayers).toHaveLength(5)
    expect(nextPrayer(dubai, times[0].time)).toEqual(times[2])
  })

  it('rolls to tomorrow at city midnight and keeps the same timetable across DST', () => {
    const beforeMidnight = Date.parse('2026-03-08T04:59Z')
    const midnight = Date.parse('2026-03-08T05:00Z')
    const afterSpringForward = Date.parse('2026-03-08T07:01Z')
    const today = schedule(newYork, midnight)
    expect(today[0].time).toBe(Date.parse('2026-03-08T09:48Z'))
    expect(schedule(newYork, beforeMidnight)[0].time).toBe(Date.parse('2026-03-07T09:50Z'))
    expect(nextPrayer(newYork, beforeMidnight)).toEqual(today[0])
    expect(schedule(newYork, afterSpringForward)).toEqual(today)
  })

  it('uses the correct solar day across the international date line at New Year', () => {
    const midnight = Date.parse('2027-01-01T00:00+13:00')
    const today = schedule(apia, midnight)
    expect(today[2].time).toBe(Date.parse('2027-01-01T12:31+13:00'))
    expect(nextPrayer(apia, midnight - 1)).toEqual(today[0])
    expect(nearbyEvents([apia], today[2].time)).toEqual([{ city: apia, ...today[2] }])
  })

  it('keeps a custom point at exactly 180° west on its intended solar date', () => {
    const now = Date.parse('2026-12-29T01:00Z')
    const onLine = city('Date line', '', 'Pacific/Fiji', 0, -180)
    const nearby = { ...onLine, lng: -179.999999 }
    const times = schedule(onLine, now)
    expect(times).toEqual(schedule(nearby, now))
    expect(times[2].time).toBe(Date.parse('2026-12-29T00:03Z'))
    expect(nextPrayer(onLine, now)).toEqual(times[3])
  })

  it('rejects out-of-sequence Asr times near polar transitions', () => {
    for (const date of ['2026-01-19', '2026-11-23']) {
      const times = schedule(tromso, Date.parse(date + 'T12:00Z'))
      expect(times[3].time).toBeNaN()
      expect(nextPrayer(tromso, times[2].time)).toEqual(times[4])
    }
  })

  it('distinguishes unavailable polar times from valid times', () => {
    const noon = Date.parse('2026-06-21T12:00Z')
    const times = schedule(tromso, noon)
    expect(times.filter(({ time }) => Number.isNaN(time)).map((t) => t.prayer)).toEqual([
      'Fajr',
      'Sunrise',
      'Maghrib',
      'Isha',
    ])
    expect(nextPrayer(tromso, times[3].time)?.prayer).toBe('Dhuhr')
  })
})

describe('solar crossing checks', () => {
  it('locates the Sun at both solstices and uses east-positive longitude', () => {
    const june = sunAt(Date.parse('2026-06-21T00:00Z'))
    const december = sunAt(Date.parse('2026-12-21T12:00Z'))
    expect(june.lat).toBeCloseTo(23.44, 1)
    expect(december.lat).toBeCloseTo(-23.44, 1)
    expect(Math.abs(june.lng)).toBeGreaterThan(179)
    expect(Math.abs(december.lng)).toBeLessThan(1)
    expect(sunAt(Date.parse('2026-03-20T06:00Z')).lng).toBeCloseTo(92, 0)
  })

  it('rejects a false sunset and its dependent night limit near polar day', () => {
    const day = Date.parse('2026-02-10T00:00Z')
    // Adhan 4.4.6 reports a sunset with the Sun still ~24° above the horizon here.
    const wave = waveAt(-74.75, day)
    expect(wave.Maghrib).toBeNaN()
    expect(wave.Isha).toBeNaN()
    expect(wave.Asr).toBeGreaterThan(wave.Dhuhr)
    expect(waveAt(-74, day).Maghrib).toBeGreaterThan(330)
  })

  it('requires daylight for Asr while retaining direct twilight in polar night', () => {
    const day = Date.parse('2026-12-24T00:00Z')
    const lowSun = waveAt(67, day)
    expect(lowSun.Asr).toBeNaN()
    expect(lowSun.Maghrib).toBeGreaterThan(lowSun.Dhuhr)
    const polarNight = waveAt(70, day)
    expect(polarNight.Asr).toBeNaN()
    expect(polarNight.Maghrib).toBeNaN()
    expect(polarNight.Fajr).toBeLessThan(polarNight.Dhuhr)
    expect(polarNight.Isha).toBeGreaterThan(polarNight.Dhuhr)
  })

  it('rejects twilight that matches neither the angle nor the night cap', () => {
    const day = Date.parse('2026-02-15T00:00Z')
    expect(waveAt(-60.25, day).Isha).toBeNaN()
    expect(waveAt(-60, day).Isha).toBeGreaterThan(330)
    expect(waveAt(-60.5, day).Isha).toBeGreaterThan(330)
  })
})

describe('global calls', () => {
  it('projects unrounded Greenwich calls onto the wave and leaves polar gaps', () => {
    const day = Date.parse('2026-06-21T00:00Z')
    const greenwich = city('Greenwich', 'GB', 'Europe/London', 51.48, 0)
    const wave = waveAt(greenwich.lat, day)
    for (const { prayer, time } of schedule(greenwich, day)) {
      if (prayer === 'Sunrise') continue
      const delta = Math.abs(wave[prayer] * 240_000 + day - time)
      expect(delta).toBeLessThanOrEqual(30_000)
    }
    expect(Number.isInteger(wave.Dhuhr * 4)).toBe(false)
    expect(waveAt(tromso.lat, day).Maghrib).toBeNaN()
  })

  it('keeps the previous evening’s Isha after local midnight', () => {
    const now = Date.parse('2026-06-22T00:30Z')
    const isha = { prayer: 'Isha', time: Date.parse('2026-06-22T00:53Z') }
    expect(nextPrayer(reykjavik, now)).toEqual(isha)
    expect(nearbyEvents([reykjavik], now)).toEqual([
      { city: reykjavik, prayer: 'Maghrib', time: Date.parse('2026-06-22T00:04Z') },
      { city: reykjavik, ...isha },
    ])
  })

  it('applies exact inclusive boundaries while scrubbing within and across cached hours', () => {
    const cities = [dubai]
    const fajr = Date.parse('2026-12-29T01:42Z')
    const halfHour = 1_800_000
    for (const offset of [halfHour, -halfHour, 0, halfHour + 1, -halfHour - 1]) {
      const events = nearbyEvents(cities, fajr + offset)
      expect(events).toEqual(
        Math.abs(offset) <= halfHour ? [{ city: dubai, prayer: 'Fajr', time: fajr }] : [],
      )
    }
    expect(nearbyEvents(cities, Date.parse('2026-12-29T03:03Z'))).toEqual([])
  })
})
