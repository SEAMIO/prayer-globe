import { it, expect } from 'vitest'
import { prayers } from '../../lib/prayers'
import { itinerary } from '../../lib/itinerary'
import { shot, stopAt } from './cinema'
import { day, wrap } from './utils/globePositionUtils'

it('each flight meets the next city, solar time and zoom, including both date boundaries', () => {
  const midnight = Date.UTC(2026, 11, 29)
  for (const prayer of prayers) {
    const route = itinerary(midnight, prayer)
    expect(stopAt(route, midnight + day - 1)).toBe(0)
    for (const [index, stop] of route.entries()) {
      const tour = { route, index, paused: false }
      const start = shot(tour, 0, true)
      const end = shot(tour, 20, true)
      const mid = shot(tour, 5, true)
      const next = shot({ ...tour, index: (index + 1) % route.length }, 0, true)
      expect(start.now).toBe(stop.time)
      expect(start.lat).toBeCloseTo(stop.city.lat)
      expect(start.lng).toBeCloseTo(stop.city.lng)
      expect(end.now).toBe(next.now)
      expect(end.lat).toBeCloseTo(next.lat)
      expect(end.lng).toBeCloseTo(next.lng)
      expect(end.zoom).toBeCloseTo(next.zoom)
      expect(mid.progress).toBeGreaterThan(0)
      expect(mid.progress).toBeLessThan(1)
      expect(Math.abs(wrap(mid.lng - start.lng))).toBeLessThan(45)
      const still = shot(tour, 5, false)
      expect(still.now).toBe(start.now)
      expect(still.lng).toBe(start.lng)
    }
  }
})
