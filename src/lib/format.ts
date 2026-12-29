import type { Prayer } from './prayers'

export const colors: Record<Prayer | 'Sunrise', string> = {
  Fajr: '#72c4ff',
  Sunrise: '#a3b3c7',
  Dhuhr: '#ffd17c',
  Asr: '#5df2c5',
  Maghrib: '#ff906b',
  Isha: '#b99aff',
}
const formats = new Map<string, Intl.DateTimeFormat>()
function format(now: number, zone: string, options: Intl.DateTimeFormatOptions) {
  if (!Number.isFinite(now)) return '—'
  const key = zone + JSON.stringify(options)
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat('en-GB', { timeZone: zone, ...options }))
  return formats.get(key)!.format(now)
}

export function clock(time: number, zone: string, twelve = false) {
  return format(time, zone, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: twelve ? 'h12' : 'h23',
  })
}

export function date(time: number, zone: string) {
  return format(time, zone, { day: 'numeric', month: 'short', weekday: 'short' })
}

export function duration(minutes: number) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60
  return [h ? h + 'h' : '', m || !h ? m + 'm' : ''].filter(Boolean).join(' ')
}
