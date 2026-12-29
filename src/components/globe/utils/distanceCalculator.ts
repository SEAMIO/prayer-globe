import type { City } from '../../../data/cities'

// Great-circle distance over a sphere with Earth's mean radius.
export function calculateDistance(a: City, b: City) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

const offsets = new Map<string, Intl.DateTimeFormat>()

// Include the date as well as clock time for comparisons across midnight.
export function utcOffset(zone: string, now: number) {
  if (!offsets.has(zone)) {
    offsets.set(
      zone,
      new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23',
      }),
    )
  }
  const { year, month, day, hour, minute } = Object.fromEntries(
    offsets
      .get(zone)!
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  )
  return Date.UTC(year, month - 1, day, hour, minute) / 60000 - Math.floor(now / 60000)
}

export function calculateTimeDifference(a: City, b: City, now: number) {
  return utcOffset(b.zone, now) - utcOffset(a.zone, now)
}
