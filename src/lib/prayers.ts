import { CalculationMethod, Coordinates, HighLatitudeRule, PrayerTimes, Rounding } from 'adhan'
import type { City } from '../data/cities'
import { sunAt } from './solar'

export type Prayer = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha'
export const prayers: Prayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']
export type EventTime = { prayer: Prayer | 'Sunrise'; time: number }
type Call = { prayer: Prayer; time: number }
export type PrayerEvent = Call & { city: City }

const hour = 3_600_000
const day = 24 * hour
const parameters = CalculationMethod.MuslimWorldLeague()
parameters.rounding = Rounding.None
// Limit twilight by a fraction of the night (18/60 for Fajr and 17/60
// for Isha), without a discontinuous change of method at a fixed latitude.
parameters.highLatitudeRule = HighLatitudeRule.TwilightAngle

const schedules = new WeakMap<City, Map<number, EventTime[]>>()
const calendars = new Map<string, Intl.DateTimeFormat>()

// Adhan 4 uses a longitude-based date and reads the supplied Date's *local*
// calendar fields. A solar day number is independent of the viewer's clock
// and of political time zones, including those across the date line.
function solarDay(city: City, time: number) {
  return Math.floor(time / day + city.lng / 360)
}

// At exactly -180°, Adhan 4 can normalize transit to the previous UTC day.
// Stay within a fraction of a metre of the boundary on the correct side.
export const dateLine = 179.999999

const rad = Math.PI / 180

function altitude(phi: number, lng: number, time: number) {
  const sun = sunAt(time)
  const dec = sun.lat * rad
  const angle = (lng - sun.lng) * rad
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(angle)) / rad
}

function calculate(lat: number, lng: number, midnight: number) {
  const date = new Date(midnight)
  const calendarDate = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12)
  const longitude = Math.max(-dateLine, Math.min(dateLine, lng))
  const times = new PrayerTimes(new Coordinates(lat, longitude), calendarDate, parameters)
  const dhuhr = times.dhuhr.getTime()
  // Near a polar transition the solver can return a finite time hours or
  // even days out of sequence. Reject crossings outside their half-day.
  const noon = dhuhr - 60_000 // MWL includes a one-minute Dhuhr adjustment.
  const morning = (t: number) => (t >= noon - 12 * hour && t < noon ? t : NaN)
  const evening = (t: number) => (t > noon && t <= noon + 12 * hour ? t : NaN)
  let sunrise = morning(times.sunrise.getTime())
  let maghrib = evening(times.maghrib.getTime())
  let fajr = morning(times.fajr.getTime())
  let isha = evening(times.isha.getTime())
  let asr = evening(times.asr.getTime())

  // A grazing crossing can produce a finite, correctly ordered time hours
  // from the event. Use an independent 0.1° tolerance to reject spurious
  // times, never to assign a replacement.
  if (Math.abs(lat) > 48) {
    const phi = lat * rad
    const atHorizon = (t: number) => Math.abs(altitude(phi, lng, t) + 50 / 60) <= 0.1
    if (!atHorizon(sunrise)) sunrise = NaN
    if (!atHorizon(maghrib)) maghrib = NaN

    // A valid twilight is either a direct crossing or Adhan's angle-based
    // night limit. In the latter case reverse the fraction to verify that
    // the implied next sunrise is actually on the horizon.
    const twilight = (t: number, boundary: number, angle: number) => {
      if (!Number.isFinite(t) || Math.abs(altitude(phi, lng, t) + angle) <= 0.1) return t
      const nextRise = maghrib + (Math.abs(t - boundary) * 60) / angle
      return nextRise > noon + 12 * hour && nextRise < noon + day && atHorizon(nextRise) ? t : NaN
    }
    fajr = twilight(fajr, sunrise, parameters.fajrAngle)
    isha = twilight(isha, maghrib, parameters.ishaAngle)

    // The standard Asr shadow must be cast above the horizon. Match Adhan's
    // reference declination for the solar date, not the visitor's local day.
    const shadow = Math.atan(1 / (1 + Math.tan(Math.abs(phi - sunAt(midnight).lat * rad)))) / rad
    const actual = altitude(phi, lng, asr)
    if (actual <= 0 || shadow <= 0 || Math.abs(actual - shadow) > 0.1) asr = NaN
  }
  const outOfOrder = toMinute(asr) <= toMinute(dhuhr) || toMinute(asr) >= toMinute(maghrib)
  return {
    fajr: fajr >= sunrise ? NaN : fajr,
    sunrise,
    dhuhr,
    asr: outOfOrder ? NaN : asr,
    maghrib,
    isha: isha <= maghrib ? NaN : isha,
  }
}

/**
 * Unrounded wave longitude at 00:00 UTC, sampled at Greenwich by default.
 * Subtract 15° per elapsed hour and wrap for the displayed moment.
 */
export function waveAt(lat: number, day: number, lng = 0): Record<Prayer, number> {
  const times = calculate(lat, lng, day)
  const degrees = (time: number) => (time - day) / 240_000 + lng
  return {
    Fajr: degrees(times.fajr),
    Dhuhr: degrees(times.dhuhr),
    Asr: degrees(times.asr),
    Maghrib: degrees(times.maghrib),
    Isha: degrees(times.isha),
  }
}

function toMinute(time: number) {
  return Math.round(time / 60_000) * 60_000
}

function forDay(city: City, index: number): EventTime[] {
  let cache = schedules.get(city)
  if (!cache) {
    cache = new Map()
    schedules.set(city, cache)
  }
  const cached = cache.get(index)
  if (cached) return cached

  const times = calculate(city.lat, city.lng, index * day)
  // Unavailable events remain NaN. Do not fill missing times with defaults.
  const result: EventTime[] = [
    { prayer: 'Fajr', time: toMinute(times.fajr) },
    { prayer: 'Sunrise', time: toMinute(times.sunrise) },
    { prayer: 'Dhuhr', time: toMinute(times.dhuhr) },
    { prayer: 'Asr', time: toMinute(times.asr) },
    { prayer: 'Maghrib', time: toMinute(times.maghrib) },
    { prayer: 'Isha', time: toMinute(times.isha) },
  ]

  cache.set(index, result)
  // Keep neighbouring days for scrubbing without accumulating a year's data.
  if (cache.size > 4) cache.delete(cache.keys().next().value!)
  return result
}

/** The timetable whose solar noon falls on the city's current civil date. */
export function schedule(city: City, now: number): EventTime[] {
  let calendar = calendars.get(city.zone)
  if (!calendar) {
    calendar = new Intl.DateTimeFormat('en', { timeZone: city.zone })
    calendars.set(city.zone, calendar)
  }
  const index = solarDay(city, now)
  const meanNoon = (index + 0.5 - city.lng / 360) * day
  const sameDate = calendar.format(meanNoon) === calendar.format(now)
  const offset = sameDate ? 0 : now < meanNoon ? -1 : 1
  return forDay(city, index + offset)
}

/** The first strictly future call, including a late Isha or tomorrow's Fajr. */
export function nextPrayer(city: City, now: number): Call | null {
  const index = solarDay(city, now)
  let next: Call | null = null
  for (let i = index - 1; i <= index + 1; i++) {
    for (const { prayer, time } of forDay(city, i)) {
      if (prayer !== 'Sunrise' && time > now && (!next || time < next.time)) {
        next = { prayer, time }
      }
    }
  }
  return next
}

const windows = new WeakMap<City[], { start: number; events: PrayerEvent[] }>()

/** Chronological calls within 30 minutes on either side of the live or preview clock. */
export function nearbyEvents(cities: City[], now: number): PrayerEvent[] {
  const start = Math.floor(now / hour) * hour
  let bucket = windows.get(cities)
  if (bucket?.start !== start) {
    const events: PrayerEvent[] = []
    const from = start - hour / 2
    const to = start + 1.5 * hour
    for (const city of cities) {
      // Mean solar midnight differs from apparent midnight by up to ~17
      // minutes. Include the adjacent day near that boundary.
      const last = solarDay(city, to + hour)
      for (let i = solarDay(city, from - hour); i <= last; i++) {
        for (const { prayer, time } of forDay(city, i)) {
          if (prayer !== 'Sunrise' && time >= from && time <= to) {
            events.push({ city, prayer, time })
          }
        }
      }
    }
    events.sort((a, b) => a.time - b.time)
    bucket = { start, events }
    windows.set(cities, bucket)
  }
  return bucket.events.filter(({ time }) => Math.abs(time - now) <= hour / 2)
}
