import { describe, expect, it } from 'vitest'
import { searchCities } from '../../../data/cities'
import { calculateDistance, calculateTimeDifference } from './distanceCalculator'
import { arc, coords, projection, vector } from './globePositionUtils'

const dubai = searchCities('Dubai')[0]
const london = searchCities('London')[0]
const time = Date.parse('2026-12-29T23:45:00Z')
describe('comparing places', () => {
  it('uses the shorter arc and keeps the same distance after a swap', () => {
    expect(calculateDistance(dubai, london)).toBeCloseTo(5486, 0)
    expect(calculateDistance(london, dubai)).toEqual(calculateDistance(dubai, london))
    expect(calculateDistance(london, london)).toBe(0)
    expect(calculateDistance({ ...london, lat: 0, lng: 180 }, { ...london, lat: 0, lng: 0 })).toBeCloseTo(
      20015,
      0,
    )
  })
  it('respects DST and distinguishes midnight from noon', () => {
    expect(calculateTimeDifference(dubai, london, time)).toBe(-240)
    expect(calculateTimeDifference(london, dubai, time)).toBe(240)
    expect(calculateTimeDifference(london, dubai, Date.parse('2026-06-01T00:00Z'))).toBe(180)
  })
  it('preserves non-hour offsets and dates across the International Date Line', () => {
    expect(calculateTimeDifference(dubai, searchCities('Kathmandu')[0], time)).toBe(105)
    expect(calculateTimeDifference(searchCities('Honolulu')[0], searchCities('Apia')[0], time)).toBe(23 * 60)
  })
  it('centers routes across the date line, not at Greenwich', () => {
    const a = { ...dubai, lat: 10, lng: 179 }
    const b = { ...dubai, lat: 10, lng: -179 }
    const halfway = coords(arc(a, b)[60])
    expect(Math.abs(halfway.lng)).toBeCloseTo(180)
    const project = projection(halfway.lng, halfway.lat, 200, 160, 150)
    expect(project(vector(a)).x).toBeLessThan(200)
    expect(project(vector(b)).x).toBeGreaterThan(200)
    expect(project(vector(a)).z).toBeGreaterThan(0.95)
  })
})
