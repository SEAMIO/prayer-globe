import { useEffect, type CSSProperties, type RefObject } from 'react'
import { CaretDown, Pause, Play, SkipBack, SkipForward, X } from '@phosphor-icons/react'
import { clock, colors, date } from '../lib/format'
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
  const { route, index, paused } = tour
  const { city, prayer, time } = route[index]
  const next = nextStop(tour)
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
      aria-label="Cinematic mode"
      style={{ '--accent': colors[prayer] } as CSSProperties}
    >
      <div className="film-head">
        <div className="film-title">
          <img src="./mark.svg?v=2" alt="" /> <span>Prayer Globe</span>
        </div>
        <label className="wave-picker">
          <PrayerIcon name={prayer} /> {prayer} <CaretDown size={15} />
          <select
            aria-label="Cinematic prayer"
            value={prayer}
            onChange={(e) => change(e.target.value as Prayer)}
          >
            {prayers.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <button className="film-exit" aria-label="Exit cinematic mode" onClick={exit}>
          <span>Exit</span>
          <X size={20} />
        </button>
      </div>
      <div className="film-caption" key={city.id + prayer} aria-live="polite" aria-atomic="true">
        <div className="film-country">{city.country}</div>
        <h1 style={{ '--letters': Math.max(7, city.name.length) } as CSSProperties}>{city.name}</h1>
        <div className="film-local">
          <div>
            <PrayerIcon name={prayer} />
            {prayer}
          </div>
          <time dateTime={new Date(time).toISOString()}>{clock(time, city.zone, twelve)}</time>
        </div>
        <p>Local time · {date(time, city.zone)}</p>
      </div>
      <div className="film-bottom">
        <div className="film-line">
          <div ref={progress} />
        </div>
        <div className="film-controls">
          <div className="film-count">
            <b>{String(index + 1).padStart(2, '0')}</b> / {route.length}
          </div>
          <div className="film-transport">
            <button aria-label="Previous city" title="Previous city" onClick={() => step(-1)}>
              <SkipBack weight="fill" />
            </button>
            <button
              className="film-play"
              aria-label={paused ? 'Resume tour' : 'Pause tour'}
              title={paused ? 'Resume tour' : 'Pause tour'}
              onClick={toggle}
            >
              {paused ? <Play weight="fill" /> : <Pause weight="fill" />}
            </button>
            <button aria-label="Next city" title="Next city" onClick={() => step(1)}>
              <SkipForward weight="fill" />
            </button>
          </div>
          <div className="film-next">
            <span>Up next</span>
            <strong>{next.city.name}</strong>
          </div>
        </div>
      </div>
    </section>
  )
}
