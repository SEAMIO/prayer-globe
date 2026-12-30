import { useMemo, useState, type FormEvent } from 'react'
import { MapPin } from '@phosphor-icons/react'
import { cityName, type City } from '../data/cities'
import { useLanguage } from '../lib/language'
import { calculateDistance } from './globe/utils/distanceCalculator'
import './CustomPlace.css'

interface Props {
  cities: City[]
  select: (city: City) => void
  exclude?: City
}

function decimal(text: string, limit: number) {
  // Decimal keyboards may produce Arabic-Indic or Eastern Arabic-Indic digits.
  const value = text
    .trim()
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace('−', '-')
    .replace(/[,٫،]/, '.')
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)) return NaN
  const n = Number(value)
  return Math.abs(n) <= limit ? n : NaN
}

function nearestCity(cities: City[], lat: number, lng: number) {
  if (!cities.length || !Number.isFinite(lat) || !Number.isFinite(lng)) return
  const point = { ...cities[0], lat, lng }
  let nearest = cities[0]
  let best = Infinity
  for (const city of cities) {
    const km = calculateDistance(point, city)
    if (km < best) {
      nearest = city
      best = km
    }
  }
  return nearest
}

// Opposite longitude signs at the date line, and any longitude at a pole,
// describe the same point even if the user chooses a different time zone.
function pointId(lat: number, lng: number) {
  const meridian = Math.abs(lat) === 90 ? 0 : lng === -180 ? 180 : lng
  return `custom:${lat},${meridian}`
}

function degree(n: number, positive: string, negative: string) {
  return Math.abs(n).toFixed(3) + '°' + (n < 0 ? negative : positive)
}

export function CustomPlace({ cities, select, exclude }: Props) {
  const { ar } = useLanguage()
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [name, setName] = useState('')
  const [override, setOverride] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const lat = decimal(latitude, 90)
  const lng = decimal(longitude, 180)
  const nearest = useMemo(() => nearestCity(cities, lat, lng), [cities, lat, lng])
  const suggested = nearest?.zone ?? 'UTC'
  const zone = override || suggested
  const options = useMemo(() => {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] }
    const zones = new Set([
      'UTC',
      ...cities.map((c) => c.zone),
      ...(intl.supportedValuesOf?.('timeZone') ?? []),
    ])
    return [...zones].sort().map((item) => (
      <option key={item} value={item}>
        {item}
      </option>
    ))
  }, [cities])

  const duplicate = exclude && pointId(lat, lng) === pointId(exclude.lat, exclude.lng)
  function validationError() {
    if (!Number.isFinite(lat))
      return ar ? (
        <>
          أدخل خط عرض بين <bdi dir="ltr">−90</bdi> و90.
        </>
      ) : (
        'Enter a latitude from −90 to 90.'
      )
    if (!Number.isFinite(lng))
      return ar ? (
        <>
          أدخل خط طول بين <bdi dir="ltr">−180</bdi> و180.
        </>
      ) : (
        'Enter a longitude from −180 to 180.'
      )
    if (duplicate) return ar ? 'اختر موقعًا آخر للمقارنة.' : 'Choose a different point to compare.'
  }
  const error = validationError()

  function zoneHint() {
    if (!nearest)
      return ar ? 'أدخل الإحداثيات لنقترح منطقة زمنية.' : 'Enter coordinates for a suggested time zone.'
    if (override) return ar ? 'نعتمد المنطقة الزمنية التي اخترتها.' : 'Using your chosen time zone.'
    if (!ar) return `Estimated from ${nearest.name}. Check the time zone, especially near borders.`
    return (
      <>
        اقتراحنا مبني على توقيت <bdi>{cityName(nearest, ar)}</bdi>. تحقّق من المنطقة الزمنية، خاصةً قرب الحدود.
      </>
    )
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (error) return
    select({
      id: pointId(lat, lng),
      name: name.trim() || (exclude?.name === 'Map pin' ? 'Map pin 2' : 'Map pin'),
      country: degree(lat, 'N', 'S') + ' · ' + degree(lng, 'E', 'W'),
      code: '',
      lat,
      lng,
      zone,
    })
  }

  function field(axis: 'Latitude' | 'Longitude', text: string, change: (s: string) => void) {
    const northSouth = axis === 'Latitude'
    const negative = /^[-−]/.test(text)
    const invalid = duplicate || (submitted && !Number.isFinite(northSouth ? lat : lng))
    const [positiveSide, negativeSide] = northSouth
      ? ar
        ? ['شمال', 'جنوب']
        : ['North', 'South']
      : ar
        ? ['شرق', 'غرب']
        : ['East', 'West']
    const side = negative ? negativeSide : positiveSide
    const other = negative ? positiveSide : negativeSide
    return (
      <div>
        <label htmlFor={axis}>{ar ? (northSouth ? 'خط العرض' : 'خط الطول') : axis}</label>
        <div className="pin-degree">
          <input
            id={axis}
            dir="ltr"
            inputMode="decimal"
            autoFocus={northSouth}
            autoComplete="off"
            placeholder={northSouth ? '25.2048' : '55.2708'}
            value={text}
            onChange={(e) => change(e.target.value.replace(/[\u061c\u200e\u200f]/g, '').trim())}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'pin-guide pin-error' : 'pin-guide'}
          />
          <button
            type="button"
            aria-label={ar ? side + '، تغيير إلى ' + other : side + ', switch to ' + other}
            onClick={() => change((negative ? '' : '-') + text.replace(/^[+−-]/, ''))}
          >
            {ar ? side : side[0]}
          </button>
        </div>
      </div>
    )
  }

  return (
    <form className="custom-place" onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        {field('Latitude', latitude, setLatitude)}
        {field('Longitude', longitude, setLongitude)}
      </div>
      <p id="pin-guide">
        {ar
          ? 'أدخل الإحداثيات بالدرجات العشرية واضغط على الاتجاه لتغييره.'
          : 'Use decimal degrees. Tap N or E to switch to south or west.'}
      </p>
      {(duplicate || submitted) && error && (
        <p role="alert" id="pin-error">
          {error}
        </p>
      )}
      <label>
        {ar ? 'اسم الموقع' : 'Place name'} <span>{ar ? '(اختياري)' : '(optional)'}</span>
        <input
          value={name}
          maxLength={24}
          dir={name ? 'auto' : undefined}
          placeholder={ar ? 'موقع على الخريطة' : 'Map pin'}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        {ar ? 'المنطقة الزمنية' : 'Time zone'}
        <select
          dir="ltr"
          value={zone}
          aria-describedby="zone-guide"
          onChange={(e) => setOverride(e.target.value === suggested ? '' : e.target.value)}
        >
          {options}
        </select>
      </label>
      <p id="zone-guide" aria-live="polite">
        {zoneHint()}
      </p>
      <button className="primary" type="submit">
        <MapPin size={18} />
        {ar ? 'استخدام الموقع' : 'Use location'}
      </button>
    </form>
  )
}
