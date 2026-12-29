import {
  ArrowLeft,
  ArrowRight,
  ArrowsLeftRight,
  CaretDown,
  Clock,
  MapPin,
  MoonStars,
  Path,
  PencilSimple,
  Sun,
  SunDim,
  SunHorizon,
  X,
} from '@phosphor-icons/react'
import { area, type City } from '../data/cities'
import { nextPrayer, schedule, type EventTime, type PrayerEvent } from '../lib/prayers'
import { clock, colors, date, duration } from '../lib/format'
import { calculateDistance, calculateTimeDifference } from './globe/utils/distanceCalculator'

export function PrayerIcon({ name }: { name: EventTime['prayer'] }) {
  if (name === 'Fajr')
    return (
      <svg
        aria-hidden
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 17h18M6 21h12M18 14a7 7 0 0 1-8-11 7.5 7.5 0 0 0-4 11M17 3v6M14 6h6" />
      </svg>
    )
  const Icon = { Sunrise: SunHorizon, Dhuhr: Sun, Asr: SunDim, Maghrib: SunHorizon, Isha: MoonStars }[name]
  return <Icon aria-hidden size={21} weight="regular" />
}

type Choose = (city: City) => void
interface FeedProps {
  events: PrayerEvent[]
  choose: Choose
  hover: (city?: City) => void
  twelve: boolean
}

export function EventList({ events, choose, hover, twelve }: FeedProps) {
  return (
    <ul className="feed">
      {events.map(({ city, prayer, time }) => (
        <li key={city.id + prayer}>
          <button
            onClick={() => choose(city)}
            onMouseEnter={() => hover(city)}
            onMouseLeave={() => hover()}
            onFocus={() => hover(city)}
            onBlur={() => hover()}
            style={{ color: colors[prayer] }}
          >
            <span className="symbol">
              <PrayerIcon name={prayer} />
            </span>
            <span className="min-w-0 text-left">
              <strong className="truncate">{city.name}</strong>
              <small className="truncate">{area(city)}</small>
            </span>
            <span className="text-right">
              {prayer}
              <small>{clock(time, city.zone, twelve)}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Next({ city, now }: { city: City; now: number }) {
  const next = nextPrayer(city, now)
  if (!next) return <small>No upcoming time</small>
  return (
    <small style={{ color: colors[next.prayer] }}>
      {next.prayer} in {duration(Math.ceil((next.time - now) / 60000))}
    </small>
  )
}

interface DetailProps {
  selected: City[]
  now: number
  twelve: boolean
  miles: boolean
  compare: boolean
  onEdit: (i: number) => void
  onClose: () => void
  onCompare: () => void
  onSwap: () => void
  onBack: () => void
}

export function Details({
  selected,
  now,
  twelve,
  miles,
  compare,
  onEdit,
  onClose,
  onCompare,
  onSwap,
  onBack,
}: DetailProps) {
  const [a, b] = selected
  const schedules = selected.map((city) => schedule(city, now))
  const offset = b ? calculateTimeDifference(a, b, now) : 0
  const distance = b ? calculateDistance(a, b) : 0
  return (
    <section className="details">
      <div className="flex items-center justify-between gap-3">
        {compare && a && (
          <button className="plain" onClick={onBack} aria-label="Back to first city">
            <ArrowLeft />
          </button>
        )}
        <h2 className="flex-1">{compare ? 'Compare cities' : 'Prayer times'}</h2>
        <button className="plain" onClick={onClose} aria-label="Close panel">
          <X />
        </button>
      </div>
      <div className={'pair ' + (b ? 'double' : '')}>
        {selected.map((city, i) => (
          <button className="city-column" key={city.id} onClick={() => onEdit(i)} title="Change city">
            <span className="flex items-center gap-2">
              <strong>{city.name}</strong>
              <PencilSimple className="shrink-0" size={14} />
            </span>
            <small title={area(city)}>{area(city)}</small>
            <span className="local">{clock(now, city.zone, twelve)}</span>
            <small>{date(now, city.zone)}</small>
            <Next city={city} now={now} />
          </button>
        ))}
        {b && (
          <button className="swap plain" onClick={onSwap} aria-label="Swap cities">
            <ArrowsLeftRight />
          </button>
        )}
      </div>
      {compare && !b && (
        <>
          <button className="primary" onClick={() => onEdit(selected.length)}>
            <MapPin size={18} />
            Select {a ? 'second' : 'first'} city
            <CaretDown />
          </button>
          <p className="caption">Or choose a city on the globe.</p>
        </>
      )}
      {b && (
        <div className="metrics">
          <span>
            <Path size={18} />
            {Math.round(distance * (miles ? 0.621371 : 1)).toLocaleString('en-US')} {miles ? 'mi' : 'km'}
          </span>
          <span>
            <Clock size={17} />
            {b && (
              <span className="sr-only">
                {b.name} relative to {a.name}
              </span>
            )}
            {offset ? duration(Math.abs(offset)) + (offset > 0 ? ' ahead' : ' behind') : 'Same time'}
          </span>
        </div>
      )}
      {a && (
        <>
          <table>
            <caption className="sr-only">Prayer schedules in local time</caption>
            <thead>
              <tr>
                <th>Local time</th>
                {selected.map((city) => (
                  <th key={city.id}>{city.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {schedules[0].map(({ prayer }, i) => (
                <tr key={prayer}>
                  <th scope="row">
                    <span style={{ color: colors[prayer] }}>
                      <PrayerIcon name={prayer} />
                    </span>
                    {prayer}
                  </th>
                  {selected.map((city, j) => {
                    const { time } = schedules[j][i]
                    const otherDay = Number.isFinite(time) && date(now, city.zone) !== date(time, city.zone)
                    return (
                      <td key={city.id} className={time < now ? 'passed' : ''}>
                        {clock(time, city.zone, twelve)}
                        {otherDay && <sup>{time > now ? '+1' : '−1'}</sup>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="caption">Muslim World League · Standard Asr</p>
          {!compare && (
            <button className="primary" onClick={onCompare}>
              <ArrowsLeftRight size={19} />
              Compare with another city
              <ArrowRight />
            </button>
          )}
        </>
      )}
    </section>
  )
}
