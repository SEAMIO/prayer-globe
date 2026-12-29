import { rowForLatitude, meridian, solarDates } from './solarCurves'
import type { City } from '../data/cities'
import { prayers, waveAt, type Prayer, type PrayerEvent } from './prayers'

const minute = 60_000
const day = 1440 * minute
const history = 4 // current minute plus four previous minute buckets
const lookahead = 30
const count = prayers.length
const exactLeaders = 128
const limit = 64 // use the full solver closer to polar transitions

type Index = { midnight: number; buckets: number[][] }
const indices = new WeakMap<City[], Index>()

function directMinute(angle: number, lng: number) {
  return Math.round(Math.round((angle - lng) * 240_000) / minute)
}

function build(cities: City[], midnight: number): Index {
  const buckets: number[][] = Array.from({ length: history + 1440 + lookahead }, () => [])
  const samples = cities.length > exactLeaders ? solarDates(midnight) : []

  // Iterate in population order so a minute's calls never need sorting.
  // Each event fits in one integer encoding its city and prayer indices.
  for (let c = 0; c < cities.length; c++) {
    const { lat, lng } = cities[c]
    const position = rowForLatitude(lat)
    const row = Math.floor(position)
    const mix = position - row
    const fraction = (lng + meridian) / (2 * meridian)

    // One UTC day can overlap three solar dates across the world.
    for (let d = -1; d <= 1; d++) {
      // A one-hour margin covers solar drift and both query windows.
      if (d * lng < -15) continue
      // Calculate prominent cities and polar transitions directly.
      if (c < exactLeaders || Math.abs(lat) >= limit) {
        const wave = waveAt(lat, midnight + d * day, lng)
        for (let p = 0; p < count; p++) {
          const bucket = history + d * 1440 + directMinute(wave[prayers[p]], lng)
          if (bucket >= 0 && bucket < buckets.length) buckets[bucket].push(c * count + p)
        }
        continue
      }
      const { west, east } = samples[d + 1]
      for (let p = 0; p < count; p++) {
        const i = row * count + p
        const a = west[i] + (west[i + count] - west[i]) * mix
        const b = east[i] + (east[i + count] - east[i]) * mix
        const angle = a + (b - a) * fraction
        // The solver truncates to seconds. Centre the interpolated estimate
        // within that second before rounding to the nearest minute.
        // A missing sample at a distant meridian need not invalidate this
        // city's call. Check the actual site, preserving any true gap.
        const offset = Number.isFinite(angle)
          ? Math.round((angle - lng) * 4 + 0.5 / 60)
          : directMinute(waveAt(lat, midnight + d * day, lng)[prayers[p]], lng)
        const bucket = history + d * 1440 + offset
        if (bucket >= 0 && bucket < buckets.length) buckets[bucket].push(c * count + p)
      }
    }
  }
  return { midnight, buckets }
}

/** Estimated calls in (at - 5 minutes, at], then the next call within 30 minutes. */
export function worldEvents(
  cities: City[],
  at: number,
  filter: Prayer | null,
): { calls: PrayerEvent[]; next?: PrayerEvent } {
  const midnight = Math.floor(at / day) * day
  let index = indices.get(cities)
  if (index?.midnight !== midnight) {
    index = build(cities, midnight)
    indices.set(cities, index)
  }

  const now = Math.floor((at - midnight) / minute)
  const calls: PrayerEvent[] = []
  for (let offset = 0; offset >= -history; offset--) {
    const time = midnight + (now + offset) * minute
    for (const code of index.buckets[history + now + offset]) {
      const prayer = prayers[code % count]
      if (filter && prayer !== filter) continue
      calls.push({ city: cities[Math.floor(code / count)], prayer, time })
    }
  }
  for (let offset = 1; offset <= lookahead; offset++) {
    const time = midnight + (now + offset) * minute
    for (const code of index.buckets[history + now + offset]) {
      const prayer = prayers[code % count]
      if (filter && prayer !== filter) continue
      return { calls, next: { city: cities[Math.floor(code / count)], prayer, time } }
    }
  }
  return { calls }
}
