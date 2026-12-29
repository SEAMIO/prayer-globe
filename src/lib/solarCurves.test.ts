import { describe, expect, it } from 'vitest'
import { prayers, waveAt, type Prayer } from './prayers'
import { sunAt } from './solar'
import { atLatitude, rowForLatitude as row, rowCount, solarFronts, trace } from './solarCurves'

const day = 86_400_000
const wrap = (lng: number) => lng - Math.floor((lng + 180) / 360) * 360
const seasons = ['2026-03-20', '2026-06-21', '2026-09-22', '2026-12-21']

// Compare the location drawn on screen with the unrounded Adhan calculation
// for that location's solar date, which can differ from its UTC date.
function errorInSeconds(now: number, lat: number, lng: number, prayer: Prayer) {
  const solarDate = Math.floor(now / day + lng / 360) * day
  const angle = waveAt(lat, solarDate, lng)[prayer]
  return Math.abs(solarDate + (angle - lng) * 240_000 - now) / 1_000
}

describe('prayer fronts', () => {
  it.each(seasons)('agrees with direct calculations on %s across both hemispheres', (date) => {
    const midnight = Date.parse(date + 'T00:00Z')
    let max = 0
    for (let hour = 0; hour < 24; hour += 3) {
      const now = midnight + hour * 3_600_000
      const fronts = solarFronts(now)
      for (let lat = -63; lat <= 63; lat += 2) {
        for (const prayer of prayers) {
          const lng = wrap(fronts.longitude(row(lat), prayer))
          max = Math.max(max, errorInSeconds(now, lat, lng, prayer))
        }
      }
    }
    expect(max).toBeLessThan(60)
  })

  it('prefers a real crossing over an extrapolation from the other side of the date line', () => {
    const now = Date.parse('2026-09-22T03:00Z')
    const fronts = solarFronts(now)
    for (const lat of [-60.5, -59.75, 59.75, 60.5]) {
      const lng = fronts.longitude(row(lat), 'Asr')
      expect(Math.abs(lng)).toBeGreaterThan(179)
      expect(Math.abs(lng)).toBeLessThan(180)
      expect(errorInSeconds(now, lat, lng, 'Asr')).toBeLessThan(60)
    }
  })

  it.each([
    ['2026-03-20T03:06Z', -63.75],
    ['2026-06-21T03:29Z', 5.25],
    ['2026-09-22T02:53Z', 63.5],
    ['2026-12-21T03:11Z', 15],
  ] as const)('keeps the Asr date-line seam on the correct solar day at %s', (time, lat) => {
    const now = Date.parse(time)
    const lng = solarFronts(now).longitude(row(lat), 'Asr')
    expect(Math.abs(lng)).toBeGreaterThan(179.9)
    expect(Math.abs(lng)).toBeLessThan(180)
    expect(errorInSeconds(now, lat, lng, 'Asr')).toBeLessThan(90)
  })

  it('places sunset on the apparent horizon and leaves gaps at the poles', () => {
    const now = Date.parse('2026-06-21T12:00Z')
    const fronts = solarFronts(now)
    const sun = sunAt(now)
    const rad = Math.PI / 180
    for (const lat of [-67, -30, 0, 30, 65]) {
      const angle = (fronts.longitude(row(lat), 'Maghrib') - sun.lng) * rad
      const altitude = Math.asin(
        Math.sin(lat * rad) * Math.sin(sun.lat * rad) +
          Math.cos(lat * rad) * Math.cos(sun.lat * rad) * Math.cos(angle),
      )
      expect(angle).toBeGreaterThan(0)
      expect(altitude / rad).toBeCloseTo(-50 / 60, 6)
    }
    for (const lat of [-80, -70, 70, 80]) expect(fronts.longitude(row(lat), 'Maghrib')).toBeNaN()
    expect(fronts.longitude(row(-70), 'Asr')).toBeNaN()
    expect(Number.isFinite(fronts.longitude(row(70), 'Asr'))).toBe(true)
  })
})

describe('tracing a wave', () => {
  it('tapers runs at a missing row or isolated spike, but keeps a date-line crossing intact', () => {
    const line = new Float64Array(rowCount)
    const opacity = new Float32Array(rowCount).fill(1)
    trace(
      {
        longitude: (i) => {
          const lat = atLatitude(i)
          if (lat === -10) return NaN
          if (lat === 10) return 120
          return wrap(180 + lat)
        },
      },
      'Isha',
      line,
      opacity,
    )
    expect(opacity[0]).toBe(0)
    expect(opacity[rowCount - 1]).toBe(0)
    expect(line[row(-10)]).toBeNaN()
    for (const lat of [-10, 10]) {
      expect(opacity[row(lat) - 1]).toBe(0)
      expect(opacity[row(lat)]).toBe(0)
      expect(opacity[row(lat) + 1]).toBe(0)
      expect(opacity[row(lat + 1.5) + 1]).toBeCloseTo(0.5)
      expect(opacity[row(lat + 3) + 1]).toBe(1)
    }
    expect(line[row(0) - 1]).toBeGreaterThan(179)
    expect(line[row(0)]).toBe(-180)
    expect(opacity[row(0)]).toBe(1)
  })
})
