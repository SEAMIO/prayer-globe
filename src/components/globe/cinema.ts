import { cities } from '../../data/cities'
import type { PrayerEvent } from '../../lib/prayers'
import { colors } from '../../lib/format'
import { worldEvents } from '../../lib/worldEvents'
import { clamp, day, projection, vector, wrap } from './utils/globePositionUtils'
import { bloom } from './waves'

export type Tour = { route: PrayerEvent[]; index: number; paused: boolean }

export function stopAt(route: PrayerEvent[], now: number) {
  const next = route.findIndex((stop) => stop.time >= now)
  return next === -1 ? 0 : next
}

export function nextStop({ route, index }: Tour) {
  return route[(index + 1) % route.length]
}

// The camera and solar clock use the same eased path. During a long ocean
// crossing pull back and allow extra travel time. On arrival, push in slowly.
export function shot(tour: Tour, elapsed: number, motion: boolean) {
  const from = tour.route[tour.index]
  const to = nextStop(tour)
  const deltaLat = to.city.lat - from.city.lat
  const deltaLng = wrap(to.city.lng - from.city.lng)
  const distance = Math.hypot(deltaLat, deltaLng)
  const duration = 7.6 + Math.min(4, distance * 0.084)
  const progress = clamp(elapsed / duration, 0, 1)
  const travel = motion ? clamp((elapsed - 2.55) / (duration - 2.55), 0, 1) : 0
  const f = travel * travel * (3 - 2 * travel)
  const midnight = from.time - (from.time % day)
  const span = (to.time - from.time + day) % day
  const now = midnight + ((from.time - midnight + span * f) % day)
  const drift = motion ? Math.sin(progress * 2 * Math.PI) : 0
  const zoom = 1.54 + 0.09 * drift - Math.sin(f * Math.PI) * Math.min(0.39, 0.15 + distance * 0.006)
  return {
    lat: from.city.lat + deltaLat * f + drift * 0.94,
    lng: wrap(from.city.lng + deltaLng * f - drift * 1.65),
    zoom,
    now,
    from,
    to,
    progress,
    travel: f,
  }
}

type Project = ReturnType<typeof projection>

// Project all light on the same sphere as the terrain, with an expanding
// ring and a short streak at the city the camera has just reached.
function beacon(
  ctx: CanvasRenderingContext2D,
  project: Project,
  stop: PrayerEvent,
  weight: number,
  t: number,
  r: number,
) {
  if (weight <= 0) return
  const { x, y, z } = project(vector(stop.city))
  if (z <= 0) return
  const color = colors[stop.prayer]
  ctx.save()
  ctx.translate(x, y)
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = color
  for (let i = 0; i < 3; i++) {
    const phase = (t * 0.34 + i / 3) % 1
    ctx.globalAlpha = weight * (1 - phase) ** 1.7
    ctx.lineWidth = 1.6 * (1 - phase) + 0.4
    ctx.beginPath()
    ctx.arc(0, 0, 8 + r * phase, 0, 2 * Math.PI)
    ctx.stroke()
  }
  const glow = bloom(color)
  ctx.globalAlpha = weight * 0.95
  const size = r * (0.72 + 0.11 * Math.cos(t * 2.6))
  ctx.drawImage(glow, -size, -size, 2 * size, 2 * size)
  ctx.drawImage(glow, -r * 1.35, -4, r * 2.7, 8)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = weight
  ctx.lineWidth = 2
  ctx.strokeStyle = color
  ctx.fillStyle = '#091321bd'
  ctx.beginPath()
  ctx.arc(0, 0, 9, 0, 2 * Math.PI)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fffaf1'
  ctx.beginPath()
  ctx.arc(0, 0, 4.2, 0, 2 * Math.PI)
  ctx.fill()
  ctx.restore()
}

export function cityLights(
  ctx: CanvasRenderingContext2D,
  project: Project,
  frame: ReturnType<typeof shot>,
  t: number,
  radius: number,
) {
  const { from, to, now, travel } = frame
  const color = colors[from.prayer]
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const { city, time } of worldEvents(cities, now, from.prayer).calls) {
    const { x, y, z } = project(vector(city))
    if (z <= 0 || city === from.city || city === to.city) continue
    const life = 1 - (now - time) / 300000
    ctx.globalAlpha = 0.28 + life * 0.55
    ctx.drawImage(bloom(color), x - 14, y - 14, 28, 28)
  }
  ctx.restore()
  const r = clamp(radius * 0.175, 49, 115)
  beacon(ctx, project, from, 1 - travel, t, r)
  beacon(ctx, project, to, travel ** 4, t, r)
}
