import { useEffect, type CSSProperties, type RefObject } from 'react'
import { CaretDown, Pause, Play, SkipBack, SkipForward, X } from '@phosphor-icons/react'
import { useLanguage } from '../lib/language'
import { cityName, countryName } from '../data/cities'
import { clock, colors, date, prayerName } from '../lib/format'
import { prayers, type Prayer } from '../lib/prayers'
import { nextStop, type Tour } from './globe/cinema'
import { PrayerIcon } from './CityPanel'

interface Props {
  tour: Tour
  twelve: boolean
  exit: () => void
  toggle: () => void
  step: (direction: number) => void
  change: (prayer: Prayer) => void
  progress: RefObject<HTMLDivElement>
}

export function Cinematic({ tour, twelve, exit, toggle, step, change, progress }: Props) {
  const { ar } = useLanguage()
  const { route, index, paused } = tour
  const { city, prayer, time } = route[index]
  const next = nextStop(tour)
  const name = cityName(city, ar)
  const previousLabel = ar ? 'المدينة السابقة' : 'Previous city'
  const nextLabel = ar ? 'المدينة التالية' : 'Next city'
  const toggleLabel = paused
    ? ar
      ? 'متابعة الجولة'
      : 'Resume tour'
    : ar
      ? 'إيقاف الجولة مؤقتًا'
      : 'Pause tour'
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.metaKey || e.altKey || e.ctrlKey) return
      if (e.key === 'Escape') exit()
      else if (e.target instanceof HTMLSelectElement) return
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) toggle()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [exit, toggle, step])
  return (
    <section
      className="film"
      aria-label={ar ? 'جولة سينمائية' : 'Cinematic mode'}
      style={{ '--accent': colors[prayer] } as CSSProperties}
    >
      <div className="film-head">
        <div className="film-title">
          <img src="./mark.svg?v=2" alt="" /> <span>{ar ? 'عالم الأذان' : 'Prayer Globe'}</span>
        </div>
        <label className="wave-picker">
          <PrayerIcon name={prayer} /> {prayerName(prayer, ar)} <CaretDown size={15} />
          <select
            aria-label={ar ? 'الصلاة في الجولة' : 'Cinematic prayer'}
            value={prayer}
            onChange={(e) => change(e.target.value as Prayer)}
          >
            {prayers.map((p) => (
              <option key={p} value={p}>
                {prayerName(p, ar)}
              </option>
            ))}
          </select>
        </label>
        <button className="film-exit" aria-label={ar ? 'إنهاء الجولة' : 'Exit cinematic mode'} onClick={exit}>
          <span>{ar ? 'خروج' : 'Exit'}</span>
          <X size={20} />
        </button>
      </div>
      <div className="film-caption" key={city.id + prayer} aria-live="polite" aria-atomic="true">
        <div className="film-country">{countryName(city, ar)}</div>
        <h1 style={{ '--letters': Math.max(7, name.length) } as CSSProperties}>
          <bdi>{name}</bdi>
        </h1>
        <div className="film-local">
          <div>
            <PrayerIcon name={prayer} />
            {prayerName(prayer, ar)}
          </div>
          <time dateTime={new Date(time).toISOString()}>
            <bdi>{clock(time, city.zone, twelve, ar)}</bdi>
          </time>
        </div>
        <p>
          {ar ? 'التوقيت المحلي' : 'Local time'} · {date(time, city.zone, ar)}
        </p>
      </div>
      <div className="film-bottom">
        <div className="film-line">
          <div ref={progress} />
        </div>
        <div className="film-controls">
          <div className="film-count">
            <bdi dir="ltr">
              <b>{String(index + 1).padStart(2, '0')}</b> / {route.length}
            </bdi>
          </div>
          <div className="film-transport" dir="ltr">
            <button aria-label={previousLabel} title={previousLabel} onClick={() => step(-1)}>
              <SkipBack weight="fill" />
            </button>
            <button className="film-play" aria-label={toggleLabel} title={toggleLabel} onClick={toggle}>
              {paused ? <Play weight="fill" /> : <Pause weight="fill" />}
            </button>
            <button aria-label={nextLabel} title={nextLabel} onClick={() => step(1)}>
              <SkipForward weight="fill" />
            </button>
          </div>
          <div className="film-next">
            <span>{ar ? 'المحطة التالية' : 'Up next'}</span>
            <strong>
              <bdi>{cityName(next.city, ar)}</bdi>
            </strong>
          </div>
        </div>
      </div>
    </section>
  )
}
