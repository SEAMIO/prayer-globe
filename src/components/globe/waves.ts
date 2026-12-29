import { prayers, type Prayer } from '../../lib/prayers'
import { colors } from '../../lib/format'
import { atLatitude, rowCount, solarFronts, trace } from '../../lib/solarCurves'
import { projection, vector } from './utils/globePositionUtils'

type Project = ReturnType<typeof projection>
export type Point = ReturnType<Project>
const tau = 2 * Math.PI
const longitudes = new Float64Array(rowCount)
const opacity = new Float32Array(rowCount)

// A crest of light travels down the front. Cities light up in sequence with
// this same phase, independent of which side of the planet is in view.
export function crest(lat: number, t: number, prayer: Prayer) {
  const angle = lat * 0.118 + t * 1.64 + prayers.indexOf(prayer) * 2.41
  return (0.5 + 0.5 * Math.cos(angle)) ** 8
}

const blooms = new Map<string, HTMLCanvasElement>()
export function bloom(color: string) {
  const cached = blooms.get(color)
  if (cached) return cached
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 96
  const g = sprite.getContext('2d')!
  const fill = g.createRadialGradient(48, 48, 0, 48, 48, 48)
  fill.addColorStop(0, '#ffffff')
  fill.addColorStop(0.07, color + 'ff')
  fill.addColorStop(0.22, color + '8a')
  fill.addColorStop(0.55, color + '27')
  fill.addColorStop(1, color + '00')
  g.fillStyle = fill
  g.fillRect(0, 0, 96, 96)
  blooms.set(color, sprite)
  return sprite
}

function stroke(ctx: CanvasRenderingContext2D, path: Path2D, width: number, opacity: number) {
  ctx.globalAlpha = opacity
  ctx.lineWidth = width
  ctx.stroke(path)
}

export function waves(
  ctx: CanvasRenderingContext2D,
  project: Project,
  now: number,
  t: number,
  filter: Prayer | null,
  radius: number,
) {
  const fronts = solarFronts(now)
  const size = Math.min(1.55, Math.max(0.53, Math.sqrt(radius / 355)))
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const prayer of prayers) {
    if (filter && prayer !== filter) continue
    const color = colors[prayer]
    const phase = t * 0.227 + prayers.indexOf(prayer) * 0.376
    trace(fronts, prayer, longitudes, opacity)
    const path = new Path2D()
    const ends = Array.from({ length: 4 }, () => new Path2D())
    const light = new Path2D()
    const sparks = new Path2D()
    const flares: (Point & { strength: number })[] = []
    // Offset ribbons live on the sphere, on the eastern (already crossed)
    // side. They roll west and dissolve into the time-accurate leading edge.
    const echoes = Array.from({ length: 3 }, (_, j) => {
      const age = (phase + j / 3) % 1
      return { age, path: new Path2D(), last: undefined as Point | undefined }
    })
    let last: Point | undefined
    let current: Path2D | undefined
    for (let i = 0; i < rowCount; i++) {
      const lat = atLatitude(i)
      const lng = longitudes[i]
      // The same longitude interval covers fewer pixels as meridians
      // converge. Thin the glow first, leaving the leading edge visible.
      const fade = Math.min(opacity[i], (90 - Math.abs(lat)) / 16)
      // Every second row suffices for the smooth central part of each
      // curve. Retain all samples near steep or discontinuous sections.
      if (i % 2 && Math.abs(lat) < 55 && fade === 1) continue
      if (!fade) {
        last = undefined
        for (const echo of echoes) echo.last = undefined
        continue
      }
      const p = project(vector({ lat, lng }))
      const peak = crest(lat, t, prayer)
      if (p.z > 0.002) {
        const segment = fade === 1 ? path : ends[Math.floor(fade * ends.length)]
        if (!last) segment.moveTo(p.x, p.y)
        else {
          if (current !== segment) segment.moveTo(last.x, last.y)
          segment.lineTo(p.x, p.y)
          if (peak > 0.6 && fade === 1) {
            light.moveTo(last.x, last.y)
            light.lineTo(p.x, p.y)
          }
        }
        if (peak > 0.94 && i % 2 === 0) {
          const gain = Math.min(1, radius / 270, p.z * 4)
          flares.push({ ...p, strength: (peak - 0.94) * 4.5 * fade * gain })
        }
        last = p
        current = segment
      } else last = undefined
      if (p.z <= -0.32 || fade < 0.85) {
        for (const echo of echoes) echo.last = undefined
        continue
      }

      // Modulate spacing along the curve to make the wake undulate rather
      // than moving fixed parallel lines across the screen.
      const width = 11 + 2.5 * Math.sin(lat * 0.15 + t * 1.28) + 1.7 * Math.sin(lat * 0.32 - t * 1.55)
      for (const echo of echoes) {
        const q = project(vector({ lat, lng: lng + (1 - echo.age) * width }))
        if (q.z > 0.002) {
          if (!echo.last || Math.hypot(q.x - echo.last.x, q.y - echo.last.y) > radius * 0.13)
            echo.path.moveTo(q.x, q.y)
          else echo.path.lineTo(q.x, q.y)
          echo.last = q
        } else echo.last = undefined
      }
      if (i % 2) continue
      const drift = (i * 0.309017 + phase * (1.15 + 0.31 * Math.sin(i / 2))) % 1
      const spark = project(vector({ lat, lng: lng + width * (1 - drift) ** 2 }))
      if (spark.z > 0.02) {
        const r = (0.28 + 0.9 * Math.sin(drift * Math.PI) ** 2 + peak * 0.7) * size
        sparks.moveTo(spark.x + r, spark.y)
        sparks.arc(spark.x, spark.y, r, 0, tau)
      }
    }
    ctx.strokeStyle = color
    ctx.globalCompositeOperation = 'source-over'
    stroke(ctx, path, 17 * size, 0.103)
    stroke(ctx, path, 7 * size, 0.25)
    for (const { age, path } of echoes) {
      const intensity = (1 - age) * age * age * 6.75
      stroke(ctx, path, 11 * size, 0.13 * intensity)
      stroke(ctx, path, 1.45 * size, 0.52 * intensity)
    }
    ctx.globalCompositeOperation = 'lighter'
    for (const { age, path } of echoes) {
      const intensity = (1 - age) * age * age * 6.75
      stroke(ctx, path, 19 * size, 0.065 * intensity)
      stroke(ctx, path, 3 * size, 0.19 * intensity)
    }
    for (const [width, alpha] of [
      [39, 0.034],
      [24, 0.056],
      [13, 0.09],
      [7, 0.15],
      [3.6, 0.31],
      [1.55, 0.82],
    ]) {
      stroke(ctx, path, width * size, alpha)
    }
    ends.forEach((tip, j) => {
      const intensity = (j + 0.5) / ends.length
      stroke(ctx, tip, 11 * size, 0.32 * intensity)
      stroke(ctx, tip, 1.55 * size, 0.95 * intensity)
    })
    ctx.globalAlpha = 0.62
    ctx.fillStyle = color
    ctx.fill(sparks)
    stroke(ctx, light, 5 * size, 0.3)
    ctx.strokeStyle = '#fff'
    stroke(ctx, light, 1.7 * size, 0.9)
    // Weight several nearby samples so the glint crosses the space between
    // rows continuously even with the camera stopped at high zoom.
    const spread = size * 31
    for (const { x, y, strength } of flares) {
      ctx.globalAlpha = strength
      ctx.drawImage(bloom(color), x - spread, y - spread, 2 * spread, 2 * spread)
    }
  }
  ctx.restore()
}
