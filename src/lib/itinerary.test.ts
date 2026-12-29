import { describe, expect, it } from 'vitest'
import { cities } from '../data/cities'
import { itinerary } from './itinerary'
import { nearbyEvents, prayers } from './prayers'

const day = 86_400_000

describe('daily cinematic itinerary', () => {
  it.each(['2026-03-20', '2026-06-21', '2026-09-22', '2026-12-21'])(
    'covers one westward orbit with direct prayer times on %s',
    (date) => {
      const midnight = Date.parse(date + 'T00:00Z')
      for (const prayer of prayers) {
        const stops = itinerary(midnight, prayer)
        expect(stops.length).toBeGreaterThanOrEqual(28)
        expect(stops.length).toBeLessThanOrEqual(45)
        expect(new Set(stops.map((stop) => stop.city.id)).size).toBe(stops.length)
        expect(new Set(stops.map((stop) => stop.city.code)).size).toBeGreaterThan(20)
        expect(stops.some((stop) => stop.city.name === 'Makkah')).toBe(true)
        let rotation = 0
        for (const [i, stop] of stops.entries()) {
          const { city, time } = stop
          expect(cities.includes(city)).toBe(true)
          expect(stop.prayer).toBe(prayer)
          expect(time).toBeGreaterThanOrEqual(midnight)
          expect(time).toBeLessThan(midnight + day)
          expect(nearbyEvents([city], time)).toContainEqual(stop)

          // Check spacing and motion on the last-to-first transition too.
          const next = stops[(i + 1) % stops.length]
          const gap = next.time - time + (i === stops.length - 1 ? day : 0)
          expect(gap).toBeGreaterThanOrEqual(10 * 60_000)
          expect(Math.abs(city.lat - next.city.lat)).toBeLessThan(25)
          const west = (city.lng - next.city.lng + 360) % 360
          expect(west).toBeLessThan(45)
          rotation += west
        }
        expect(rotation).toBeCloseTo(360)
      }
    },
  )

  it('reuses routes during playback and refreshes at UTC midnight', () => {
    const midnight = Date.parse('2027-01-01T00:00Z')
    const today = itinerary(midnight, 'Maghrib')
    expect(itinerary(midnight + day - 1, 'Maghrib')).toBe(today)
    expect(itinerary(midnight - 1, 'Maghrib').every((stop) => stop.time < midnight)).toBe(true)
    expect(itinerary(midnight, 'Maghrib')).toEqual(today)
  })
})
