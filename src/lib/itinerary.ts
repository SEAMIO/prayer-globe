import { cities } from '../data/cities'
import { nearbyEvents, type Prayer, type PrayerEvent } from './prayers'

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

// Keep alternatives at each longitude. A coastal route that works in
// December can switch order or put two cities minutes apart in June.
const highlights = new Set([
  'Dubai',
  'Cairo',
  'Jakarta',
  'Kuala Lumpur',
  'Tokyo',
  'Istanbul',
  'Manila',
  'Los Angeles',
  'Dakar',
  'Dhaka',
  'Singapore',
  'Bangkok',
  'Madrid',
  'Caracas',
  'Hong Kong',
  'Casablanca',
  'Rome',
])
const landmarks = new Set([
  ...highlights,
  'Honolulu',
  'Tarawa',
  'Majuro',
  'Palikir',
  'Saipan',
  'Hagåtña',
  'Osaka',
  'Seoul',
  'Shanghai',
  'Taipei',
  'Hanoi',
  'Ho Chi Minh City',
  'Yangon',
  'Kathmandu',
  'Delhi',
  'Mumbai',
  'Karachi',
  'Kabul',
  'Muscat',
  'Doha',
  'Riyadh',
  'Makkah',
  'Amman',
  'Athens',
  'Tunis',
  'Algiers',
  'Nouakchott',
  'Praia',
  'Fortaleza',
  'Belém',
  'Manaus',
  'Bogotá',
  'Panama City',
  'San José',
  'Guatemala City',
  'Houston',
  'Mexico City',
  'Denver',
  'Phoenix',
  'San Francisco',
])
const candidates = cities.filter((city) => landmarks.has(city.name))

// Prefer regular, westward steps. Strongly penalize large changes in
// latitude, but allow longer flights across sparsely populated oceans.
function leg(a: PrayerEvent, b: PrayerEvent) {
  const duration = ((b.time - a.time + day) % day) / minute
  const west = ((a.city.lng - b.city.lng + 540) % 360) - 180
  if (duration < 10 || west < 0) return Infinity

  const latitude = Math.abs(b.city.lat - a.city.lat)
  const timing = (Math.min(duration, 95) / 40 - 1) ** 2 + Math.max(0, duration - 95) / 10
  const travel = (latitude / 23) ** 2 + (Math.max(0, latitude - 19) / 6) ** 2 + (west / 36) ** 2
  const repeatCountry = a.city.code === b.city.code ? 0.35 : 0
  const reward = highlights.has(b.city.name) ? 1.16 : 0.46
  return timing + travel + repeatCountry - reward
}

function route(stops: PrayerEvent[]) {
  // Solve a shortest path through time, beginning and ending at Makkah.
  // Scoring the closing leg avoids a jump when the UTC day loops.
  const pivot = Math.max(
    0,
    stops.findIndex((event) => event.city.name === 'Makkah'),
  )
  const loop = [...stops.slice(pivot), ...stops.slice(0, pivot + 1)]
  const cost = new Array<number>(loop.length).fill(Infinity)
  const previous = new Array<number>(loop.length)
  cost[0] = 0
  for (let i = 1; i < loop.length; i++) {
    for (let j = 0; j < i; j++) {
      const option = cost[j] + leg(loop[j], loop[i])
      if (option < cost[i]) {
        cost[i] = option
        previous[i] = j
      }
    }
  }
  const result: PrayerEvent[] = []
  for (let i = loop.length - 1; i > 0; i = previous[i]) result.push(loop[i])
  return result.sort((a, b) => a.time - b.time)
}

function dailyCalls(midnight: number) {
  const events = new Map<Prayer, PrayerEvent[]>()
  // Query the direct Adhan calculation in adjacent one-hour windows. Filter
  // the right endpoint to avoid duplicating calls on exact hour boundaries.
  for (let t = midnight; t < midnight + day; t += hour) {
    for (const event of nearbyEvents(candidates, t + hour / 2)) {
      if (event.time >= t + hour) continue
      const stops = events.get(event.prayer) ?? []
      if (!stops.some((other) => other.city === event.city)) stops.push(event)
      events.set(event.prayer, stops)
    }
  }
  for (const [prayer, stops] of events) events.set(prayer, route(stops))
  return events
}

let cache: { midnight: number; routes: Map<Prayer, PrayerEvent[]> } | undefined

/** One circular tour, sorted by UTC call time for the requested date. */
export function itinerary(now: number, prayer: Prayer): PrayerEvent[] {
  const midnight = Math.floor(now / day) * day
  if (cache?.midnight !== midnight) cache = { midnight, routes: dailyCalls(midnight) }
  return cache.routes.get(prayer) ?? []
}
