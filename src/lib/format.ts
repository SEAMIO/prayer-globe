import type { Prayer } from './prayers'

export const colors: Record<Prayer | 'Sunrise', string> = {
  Fajr: '#72c4ff',
  Sunrise: '#a3b3c7',
  Dhuhr: '#ffd17c',
  Asr: '#5df2c5',
  Maghrib: '#ff906b',
  Isha: '#b99aff',
}
const arabicNames = {
  Fajr: 'الفجر',
  Sunrise: 'الشروق',
  Dhuhr: 'الظهر',
  Asr: 'العصر',
  Maghrib: 'المغرب',
  Isha: 'العشاء',
}
export function prayerName(prayer: Prayer | 'Sunrise', ar: boolean) {
  return ar ? arabicNames[prayer] : prayer
}

// Keep digits consistent with the 24-hour UTC ruler in both languages.
export const arabicLocale = 'ar-EG-u-nu-latn'
const formats = new Map<string, Intl.DateTimeFormat>()
function format(now: number, zone: string, ar: boolean, options: Intl.DateTimeFormatOptions) {
  if (!Number.isFinite(now)) return '—'
  const locale = ar ? arabicLocale : 'en-GB'
  const key = locale + zone + JSON.stringify(options)
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }))
  return formats.get(key)!.format(now)
}

export function clock(time: number, zone: string, twelve = false, ar = false) {
  return format(time, zone, ar, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: twelve ? 'h12' : 'h23',
  })
}

export function date(time: number, zone: string, ar = false) {
  return format(time, zone, ar, { day: 'numeric', month: 'short', weekday: 'short' })
}

export function duration(minutes: number, ar = false) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60
  if (ar) {
    // Use the oblique dual after بعد and for differences in time.
    const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + (h >= 3 && h <= 10 ? ' ساعات' : ' ساعة')
    const mins = m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m + (m >= 3 && m <= 10 ? ' دقائق' : ' دقيقة')
    if (!h) return mins
    return m ? hours + ' و' + mins : hours
  }
  return [h ? h + 'h' : '', m || !h ? m + 'm' : ''].filter(Boolean).join(' ')
}
