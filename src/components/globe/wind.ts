import { projection, vector } from './utils/globePositionUtils'

// Illustrative streamlines. Group a few neighbouring strokes together so a
// gust reads as a patch of air moving over Earth, distinct from a prayer path.
const gusts = Array.from({ length: 148 }, (_, i) => {
  const lat = ((i + 0.5) / 148 - 0.5) * 137
  const lng = i * 137.508
  const phase = (i * 0.683) % 1
  return {
    lat,
    lng,
    phase,
    speed: 0.095 + 0.052 * Math.sin(13.7 * i) ** 2,
    drift: Math.abs(lat) < 29 ? -1 : 1,
  }
})

export function wind(
  ctx: CanvasRenderingContext2D,
  project: ReturnType<typeof projection>,
  seconds: number,
  radius: number,
) {
  ctx.save()
  ctx.strokeStyle = '#d9f6ff'
  ctx.lineCap = 'round'
  ctx.lineWidth = Math.min(1.15, 0.56 + radius / 1100)
  for (const gust of gusts) {
    const { lat, lng, speed, phase, drift } = gust
    const life = (seconds * speed + phase) % 1
    const longitude = lng + drift * (life - 0.5) * 27
    const mid = project(vector({ lat, lng: longitude }))
    if (mid.z < 0.16) continue
    const strength = Math.sin(life * Math.PI) ** 2 * Math.min(1, (mid.z - 0.16) * 3)
    if (strength < 0.04) continue
    function point(offset: number, track: number) {
      const x = longitude + drift * (offset - 1.1 * track)
      const y = lat + 1.33 * Math.sin(x * 0.21 + lat) + track * 0.72
      return project(vector({ lat: y, lng: x }))
    }
    for (let lane = -1; lane <= 1; lane++) {
      const span = lane ? 2.15 : 3.9
      const a = point(-span, lane)
      const b = point(0, lane)
      const c = point(span, lane)
      ctx.globalAlpha = strength * (lane ? 0.17 : 0.31)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.quadraticCurveTo(2 * b.x - (a.x + c.x) / 2, 2 * b.y - (a.y + c.y) / 2, c.x, c.y)
      ctx.stroke()
    }
  }
  ctx.restore()
}
