import { cities, cityName, type City } from '../../data/cities'
import { prayers, type Prayer, type PrayerEvent } from '../../lib/prayers'
import { colors } from '../../lib/format'
import { projection, vector } from './utils/globePositionUtils'
import { bloom, crest, type Point } from './waves'

type Project = ReturnType<typeof projection>
type Mark = Point & { city: City }
export type Hit = { x: number; y: number; w: number; h: number; city: City }
const major = [
  'Makkah',
  'Istanbul',
  'Dubai',
  'Cairo',
  'Karachi',
  'London',
  'Jakarta',
  'Delhi',
  'Nairobi',
  'Tokyo',
  'Lagos',
  'Dakar',
  'Paris',
  'New York',
  'Moscow',
  'Sydney',
  'Tehran',
  'Dhaka',
  'Cape Town',
  'Riyadh',
  'Kuala Lumpur',
  'Beijing',
  'Casablanca',
  'Johannesburg',
  'Singapore',
  'São Paulo',
  'Los Angeles',
  'Buenos Aires',
  'Toronto',
  'Chicago',
  'Perth',
  'Mumbai',
  'Madrid',
  'Rome',
  'Bangkok',
  'Auckland',
  'Seoul',
  'Mexico City',
  'Honolulu',
]
const majorCities = major.map((name) => cities.find((c) => c.name === name))
const atlas = cities
  .map((city, i) => ({
    city,
    point: vector(city),
    rank: majorCities.includes(city) ? majorCities.indexOf(city) : i + major.length,
  }))
  .sort((a, b) => a.rank - b.rank)

function dot(ctx: CanvasRenderingContext2D, p: Point, r: number, color: string) {
  ctx.beginPath()
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

// Keep all places in the feed, but combine close neighbours for drawing.
// Recompute only when the displayed minute or the zoom level changes.
const rank = new Map(atlas.map((a) => [a.city, a.rank]))
let previous: PrayerEvent[] | undefined
let previousStep = 0
let highlights: ReturnType<typeof cluster>
function cluster(calls: PrayerEvent[], step: number) {
  const bins = new Map<number, { city: City; prayer: Prayer; count: number }>()
  for (const { city, prayer } of calls) {
    const key =
      (Math.floor(city.lat / step) * 4096 + Math.floor(city.lng / step)) * prayers.length +
      prayers.indexOf(prayer)
    const cell = bins.get(key)
    if (!cell) bins.set(key, { city, prayer, count: 1 })
    else {
      cell.count++
      if ((rank.get(city) ?? Infinity) < (rank.get(cell.city) ?? Infinity)) {
        cell.city = city
        cell.prayer = prayer
      }
    }
  }
  const lights = [...bins.values()].map((b) => ({ ...b, point: vector(b.city) }))
  lights.sort((a, b) => (rank.get(a.city) ?? Infinity) - (rank.get(b.city) ?? Infinity) || b.count - a.count)
  return lights
}

const closeUps = new WeakMap<City[], typeof atlas>()
function landmarks(world: City[], zoom: number) {
  if (zoom < 1.65) return atlas
  let result = closeUps.get(world)
  if (!result) {
    result = [...atlas]
    const cells = new Set<number>()
    for (const city of world) {
      const cell = Math.floor(city.lat) * 512 + Math.floor(city.lng)
      if (cells.has(cell)) continue
      cells.add(cell)
      if (!rank.has(city)) result.push({ city, point: vector(city), rank: Infinity })
    }
    closeUps.set(world, result)
  }
  return result
}

function beacon(ctx: CanvasRenderingContext2D, p: Mark, prayer: Prayer | undefined, time: number) {
  ctx.save()
  const color = prayer ? colors[prayer] : '#ffdf96'
  const power = prayer ? crest(p.city.lat, time, prayer) : 0.8
  const phase = (time * 0.42 + Math.abs(p.city.lat) * 0.03) % 1
  ctx.strokeStyle = color
  ctx.globalAlpha = (0.38 + power * 0.52) * (1 - phase)
  ctx.beginPath()
  ctx.arc(p.x, p.y, 5 + phase * (15 + 8 * power), 0, 2 * Math.PI)
  ctx.stroke()
  const r = 11 + power * 17
  ctx.globalAlpha = 0.65 + 0.35 * power
  ctx.drawImage(bloom(color), p.x - r, p.y - r, r * 2, r * 2)
  ctx.globalAlpha = 1
  dot(ctx, p, prayer ? 3.2 + power * 1.7 : 6, color)
  dot(ctx, p, prayer ? 1.75 + power * 1.3 : 3.5, '#fff')
  ctx.restore()
}

export function markers(
  ctx: CanvasRenderingContext2D,
  project: Project,
  selected: City[],
  calls: PrayerEvent[],
  hover: City | undefined,
  time: number,
  width: number,
  height: number,
  zoom: number,
  world: City[],
  ar: boolean,
) {
  const visible: Mark[] = []
  const hits: Hit[] = []
  const mobile = width < 560 || height < 350
  const labels: Hit[] = []
  const step = zoom > 2.5 ? 0.4 : zoom > 1.35 ? 0.8 : 1.4
  if (previous !== calls || previousStep !== step) {
    highlights = cluster(calls, step)
    previous = calls
    previousStep = step
  }
  const focus = (city: City) => selected.includes(city) || hover === city
  const active = new Map<City, Prayer>()
  const ordered: Mark[] = []
  function place(city: City, point: ReturnType<typeof vector>) {
    const p = project(point)
    if (p.z < 0.045 || p.x < 0 || p.y < 0 || p.x > width || p.y > height) return
    hits.push({ city, x: p.x - 6, y: p.y - 6, w: 12, h: 12 })
    return { ...p, city }
  }
  for (const city of new Set(hover ? [...selected, hover] : selected)) {
    const mark = place(city, vector(city))
    if (mark) ordered.push(mark)
  }
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const { city, point, prayer, count } of highlights) {
    if (focus(city)) continue
    const mark = place(city, point)
    if (!mark) continue
    active.set(city, prayer)
    ordered.push(mark)
    const peak = crest(city.lat, time, prayer)
    const r = (mobile ? 4 : 6) + Math.min(5, Math.log2(count)) + peak * 8
    ctx.globalAlpha = 0.35 + 0.55 * peak
    ctx.drawImage(bloom(colors[prayer]), mark.x - r, mark.y - r, 2 * r, 2 * r)
  }
  ctx.restore()
  const beacons: Mark[] = []
  for (const p of ordered) {
    if (!focus(p.city) && beacons.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < (mobile ? 26 : 34))) continue
    beacon(ctx, p, active.get(p.city), time)
    beacons.push(p)
  }
  for (const { city, point, rank } of landmarks(world, zoom)) {
    if (focus(city) || active.has(city)) continue
    const mark = place(city, point)
    if (!mark) continue
    if (rank < 150 * zoom || zoom > 2.5) dot(ctx, mark, rank < major.length ? 1.8 : 0.95, '#fbe3aeaa')
    visible.push(mark)
  }
  ordered.push(...visible)
  ctx.save()
  ctx.textBaseline = 'middle'
  let highlighted = 0
  for (const p of ordered) {
    const { city, x, y, z } = p
    const prayer = active.get(city)
    const pinned = focus(city)
    const strong = pinned || (!!prayer && highlighted < (mobile ? 1 : 3) && beacons.includes(p) && z > 0.36)
    if (!pinned && (z < 0.35 || labels.length >= (mobile ? 6 : 12) || (prayer && !strong))) continue
    if (labels.some((l) => l.city === city)) continue
    let name = cityName(city, ar)
    // The atlas may fall back to a city's local name. Shape and measure
    // each label in its own script without mirroring the map coordinates.
    const arabic = /\p{Script=Arabic}/u.test(name)
    ctx.direction = arabic ? 'rtl' : 'ltr'
    const fontSize = (mobile ? 11 : strong ? 13 : 12) + (arabic ? 2 : 0)
    const face = arabic ? '"Noto Sans Arabic Variable"' : '"Geist Variable"'
    ctx.font = (strong ? '600 ' : '500 ') + fontSize + 'px ' + face + ', sans-serif'
    if (name.length > 23) name = Array.from(name).slice(0, 21).join('').trimEnd() + '…'
    const metrics = ctx.measureText(name)
    const w = Math.ceil(metrics.width) + (strong ? 22 : 4)
    const h = (strong ? 28 : 18) + (arabic ? 4 : 0)
    const left = Math.max(3, Math.min(width - w - 3, x - w / 2))
    let top = y - h - (strong ? 15 : 4)
    const gap = mobile ? 8 : 18
    const overlaps = () =>
      labels.some(
        (l) => left < l.x + l.w + gap && left + w + gap > l.x && top < l.y + l.h + gap && top + h + gap > l.y,
      )
    if (!pinned && (top < 4 || overlaps())) continue
    if (pinned && (top < 4 || overlaps())) top = y + 15
    const label = { city, x: left, y: Math.max(2, top), w, h }
    labels.push(label)
    const c = pinned ? '#ffe0a2' : prayer ? colors[prayer] : '#fff'
    if (strong) {
      highlighted++
      ctx.strokeStyle = c + 'bd'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x, top > y ? label.y : label.y + h)
      ctx.stroke()
      ctx.beginPath()
      ctx.roundRect(left, label.y, w, h, 8)
      ctx.fillStyle = '#091525ee'
      ctx.fill()
      ctx.strokeStyle = c + '88'
      ctx.stroke()
    } else {
      dot(ctx, p, 3, '#081426')
      dot(ctx, p, 2, '#fff1ce')
    }
    ctx.textAlign = 'center'
    ctx.fillStyle = strong ? c : '#f2f6ff'
    ctx.shadowColor = '#030913'
    ctx.shadowBlur = strong ? 0 : 4
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#071120ad'
    // Center Arabic ink, including dots below the baseline, in the badge.
    const offset = arabic ? (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2 : 0
    const center = label.y + h / 2 + offset
    if (!strong) ctx.strokeText(name, left + w / 2, center)
    ctx.fillText(name, left + w / 2, center)
    ctx.shadowBlur = 0
    ctx.lineWidth = 1
  }
  ctx.restore()
  return { labels, hits }
}
