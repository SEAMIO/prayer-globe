import { dateLine, prayers, waveAt, type Prayer } from './prayers'
import { sunAt } from './solar'

const day = 86_400_000
const resolution = 4
export const meridian = 135
const count = prayers.length
const rad = Math.PI / 180
const last = 180 * resolution
export const rowCount = last + 1

// Solar dates overlap the previous and next UTC dates. Sampling opposite
// meridians captures the change in declination during the solar day.
function sample(midnight: number, lng: number) {
  const grid = new Float64Array(rowCount * count)
  for (let i = 0; i <= last; i++) {
    const angles = waveAt(atLatitude(i), midnight, lng)
    for (let p = 0; p < count; p++) grid[i * count + p] = angles[prayers[p]]
  }
  return grid
}

function build(midnight: number) {
  return [-1, 0, 1].map((offset) => ({
    west: sample(midnight + offset * day, -meridian),
    east: sample(midnight + offset * day, meridian),
  }))
}

let cache: { midnight: number; dates: ReturnType<typeof build> } | undefined

export function solarDates(midnight: number) {
  if (cache?.midnight !== midnight) cache = { midnight, dates: build(midnight) }
  return cache.dates
}

export function rowForLatitude(lat: number) {
  return (lat + 90) * resolution
}

export function atLatitude(index: number) {
  return index / resolution - 90
}

export function solarFronts(now: number) {
  const midnight = Math.floor(now / day) * day
  const dates = solarDates(midnight)
  const turn = (now - midnight) / 240_000
  const sun = sunAt(now)
  const dec = sun.lat * rad
  const vertical = Math.sin(dec)
  const horizontal = Math.cos(dec)
  // The Muslim World League settings include one minute after transit.
  const noon = sunAt(now - 60_000).lng
  const sunset = Math.sin((-50 / 60) * rad)

  function longitude(row: number, prayer: Prayer) {
    if (prayer === 'Dhuhr') return noon
    if (prayer === 'Maghrib') {
      // Sunset follows the evening half of the apparent horizon. There
      // is no such crossing during polar night or midnight sun.
      const lat = atLatitude(row) * rad
      const cosine = (sunset - Math.sin(lat) * vertical) / (Math.cos(lat) * horizontal)
      return sun.lng + Math.acos(cosine) / rad
    }
    const k = row * count + prayers.indexOf(prayer)
    // Invert the same linear model used by the global city feed. The
    // civil UTC offset affects the displayed clock only.
    let nearestEdge = NaN
    // The Asr shadow uses declination at the start of its solar date.
    // The daily step is largest near equinox and can exceed one minute.
    let distance = prayer === 'Asr' ? 0.35 : 0.25
    for (let d = 0; d < 3; d++) {
      const a = dates[d].west[k]
      const b = dates[d].east[k]
      if (!Number.isFinite(a + b) || Math.abs(a - b) > 8) continue
      const slope = (b - a) / (2 * meridian)
      const lng = ((a + b) / 2 - turn + (d - 1) * 360) / (1 - slope)
      if (Math.abs(lng) <= dateLine) return lng
      // A change of solar date can leave a narrow gap. Only snap to the
      // nearest edge as a last resort, never over a valid neighboring date.
      const error = Math.abs(lng) - dateLine
      if (error < distance) {
        nearestEdge = Math.sign(lng) * dateLine
        distance = error
      }
    }
    return nearestEdge
  }
  return { longitude }
}

// Avoid drawing diagonal connectors between separate branches of the
// twilight solution at polar transitions. Taper the ends of each run.
export function trace(
  fronts: ReturnType<typeof solarFronts>,
  prayer: Prayer,
  longitude: Float64Array,
  opacity: Float32Array,
) {
  let start = 0
  for (let i = 0; i <= last + 1; i++) {
    const x = i > last ? NaN : fronts.longitude(i, prayer)
    if (i <= last) longitude[i] = x
    const delta = i === 0 ? 0 : Math.abs(x - longitude[i - 1])
    const gap = !Number.isFinite(x) || Math.min(delta, Math.abs(delta - 360)) > 6
    if (!gap) continue
    for (let j = start; j < i; j++) {
      const edge = Math.min(j - start, i - 1 - j)
      opacity[j] = Math.min(1, edge / (3 * resolution))
    }
    if (i <= last) opacity[i] = 0
    start = Number.isFinite(x) ? i : i + 1
  }
}
