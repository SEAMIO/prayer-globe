import { Vector3 } from 'three'
import type { City } from '../../../data/cities'

export const rad = Math.PI / 180
export const day = 86400000
export const wrap = (degrees: number) => degrees - 360 * Math.floor((degrees + 180) / 360)
export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

export function vector({ lat, lng }: Pick<City, 'lat' | 'lng'>) {
  const c = Math.cos(lat * rad)
  return new Vector3(c * Math.sin(lng * rad), Math.sin(lat * rad), c * Math.cos(lng * rad))
}

export function coords(point: Vector3) {
  return { lat: Math.asin(point.y) / rad, lng: Math.atan2(point.x, point.z) / rad }
}

export function arc(a: City, b: City) {
  const start = vector(a)
  const end = vector(b)
  const angle = start.angleTo(end)
  const axis = new Vector3().crossVectors(start, end)
  if (axis.lengthSq() < 1e-12) axis.crossVectors(start, new Vector3(0, 1, 0))
  axis.normalize()
  return Array.from({ length: 121 }, (_, i) => start.clone().applyAxisAngle(axis, (angle * i) / 120))
}

export { sunAt } from '../../../lib/solar'

export function projection(lng: number, lat: number, cx: number, cy: number, r: number) {
  const east = vector({ lat: 0, lng: lng + 90 })
  const front = vector({ lat, lng })
  const up = new Vector3().crossVectors(front, east)
  return (p: Vector3) => ({ x: cx + r * p.dot(east), y: cy - r * p.dot(up), z: p.dot(front) })
}
