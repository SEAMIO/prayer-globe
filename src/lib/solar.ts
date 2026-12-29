const rad = Math.PI / 180
const epoch = Date.UTC(2000, 0, 1, 12)

/**
 * Subsolar point in degrees east and north. US Naval Observatory,
 * "Computing Approximate Solar Coordinates", relative to J2000.0.
 * https://aa.usno.navy.mil/faq/sun_approx
 */
export function sunAt(now: number) {
  const days = (now - epoch) / 86_400_000
  const anomaly = (357.529 + 0.98560028 * days) * rad
  const mean = 280.459 + 0.98564736 * days
  const longitude = (mean + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * rad
  const tilt = (23.439 - 0.00000036 * days) * rad
  const lat = Math.asin(Math.sin(tilt) * Math.sin(longitude)) / rad
  const rightAscension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude)) / rad
  const meridian = rightAscension - mean - 360 * (days % 1)
  return { lat, lng: meridian - 360 * Math.floor((meridian + 180) / 360) }
}
