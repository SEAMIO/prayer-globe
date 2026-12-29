import { describe, expect, it } from 'vitest'
import type { City } from '../data/cities'
import { nearbyEvents, schedule } from './prayers'
import { worldEvents } from './worldEvents'

const minute = 60_000
const dubai: City = {
  id: '1',
  name: 'Dubai',
  country: 'United Arab Emirates',
  code: 'AE',
  zone: 'Asia/Dubai',
  lat: 25.2048,
  lng: 55.2708,
}

describe('world prayer feed', () => {
  it('handles the inclusive start, exclusive end and 30-minute lookahead across UTC midnight', () => {
    const cities = [dubai]
    const time = Date.parse('2026-06-22T00:00Z')
    const event = { city: dubai, prayer: 'Fajr', time }
    expect(worldEvents(cities, time - 30 * minute - 1, null).next).toBeUndefined()
    expect(worldEvents(cities, time - 30 * minute, null).next).toEqual(event)
    expect(worldEvents(cities, time - 1, 'Dhuhr').next).toBeUndefined()
    expect(worldEvents(cities, time, null).calls).toEqual([event])
    expect(worldEvents(cities, time + 5 * minute - 1, 'Fajr').calls).toEqual([event])
    expect(worldEvents(cities, time + 5 * minute, null).calls).toEqual([])
    const sunrise = schedule(dubai, time)[1]
    expect(worldEvents(cities, sunrise.time, null).calls).toEqual([])
  })

  it('orders newest calls first and resolves time ties by input population order', () => {
    const places = [dubai, { ...dubai, id: '2', lng: dubai.lng - 0.5 }, { ...dubai, id: '3' }]
    const now = Date.parse('2026-12-29T08:24Z')
    const result = worldEvents(places, now, null)
    expect(result.calls.map((e) => e.city.id)).toEqual(['2', '1', '3'])
    expect(worldEvents(places, now - 3 * minute, 'Dhuhr').next?.city).toBe(dubai)
    expect(worldEvents(places, now, 'Asr').calls).toEqual([])
    expect(worldEvents(places, now - 2 * minute, null).calls).toHaveLength(2)
  })

  it('keeps the previous solar date in the first minutes of a UTC day', () => {
    const west = { ...dubai, zone: 'Pacific/Apia', lat: -13.83, lng: -179.8 }
    const now = Date.parse('2026-06-21T00:04Z')
    const places = [west]
    const expected = nearbyEvents(places, now).filter((e) => e.time <= now)
    expect(expected).toHaveLength(1)
    expect(worldEvents(places, now, null).calls).toEqual(expected)
  })

  it('checks the actual site when a sampled meridian lacks twilight', () => {
    const ushuaia = {
      id: 'ushuaia',
      name: 'Ushuaia',
      code: 'AR',
      country: 'Argentina',
      zone: 'America/Argentina/Ushuaia',
      lat: -54.8,
      lng: -68.3,
    }
    // Both reference meridians lack Isha on the adjacent -54.75° row.
    // Place these after the exact leaders to exercise the sampled lookup.
    const gap = { ...ushuaia, id: 'gap', lat: -54.75 }
    const places = [...Array.from({ length: 128 }, (_, i) => ({ ...dubai, id: String(i) })), ushuaia, gap]
    const now = Date.parse('2026-01-29T03:01Z')
    const expected = nearbyEvents([ushuaia, gap], now).filter((e) => e.prayer === 'Isha')
    expect(expected).toEqual([{ city: ushuaia, time: now, prayer: 'Isha' }])
    expect(worldEvents(places, now, 'Isha').calls).toEqual(expected)
  })

  it('agrees within one minute with direct calculations across the globe, including polar gaps', () => {
    const places = Array.from({ length: 256 }, (_, i) => ({
      ...dubai,
      id: String(i),
      lat: ((i * 37.3) % 151) - 75,
      lng: ((i * 41.4) % 359) - 179,
    }))
    const day = Date.parse('2026-06-21T00:00Z')
    const actual = new Map<string, number>()
    for (let m = 4; m < 1440; m += 5) {
      for (const e of worldEvents(places, day + m * minute, null).calls) {
        actual.set(e.city.id + e.prayer, e.time)
      }
    }
    let checked = 0
    for (let h = 0; h <= 24; h++) {
      for (const e of nearbyEvents(places, day + h * 60 * minute)) {
        if (e.time <= day + minute || e.time >= day + 1438 * minute) continue
        expect(Math.abs(actual.get(e.city.id + e.prayer)! - e.time)).toBeLessThanOrEqual(minute)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(1100)
  })
})
