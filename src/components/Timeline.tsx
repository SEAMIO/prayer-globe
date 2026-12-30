import { useRef, useState, type PointerEvent } from 'react'
import type { useTimeline } from './useTimeline'
import { CaretDown, Pause, Play } from '@phosphor-icons/react'
import { day } from './globe/utils/globePositionUtils'

import { useLanguage } from '../lib/language'
import { arabicLocale } from '../lib/format'
import './Timeline.css'

const minutesPerDay = 1440
const percentage = (fraction: number) => `${fraction * 100}%`
const twoDigits = (value: number) => String(value).padStart(2, '0')

// Each label belongs to its tick, including the two midnight boundaries.
const marks = Array.from({ length: 97 }, (_, quarter) => {
  const major = quarter % 12 === 0
  const weight = major ? 'major' : quarter % 4 === 0 ? 'hour' : quarter % 2 === 0 ? 'half' : 'quarter'
  return (
    <span key={quarter} className={`time-mark ${weight}`} style={{ left: percentage(quarter / 96) }}>
      {major && <span>{twoDigits(quarter / 4)}:00</span>}
    </span>
  )
})

// Native range thumbs shorten the usable width. Map pointers to the same
// 24-hour scale as the ticks while keeping native keys and assistive input.
function minuteAt(event: PointerEvent<HTMLDivElement>) {
  const { left, width } = event.currentTarget.getBoundingClientRect()
  const value = ((event.clientX - left) * minutesPerDay) / width
  const tick = Math.round(value / 15) * 15
  // At phone widths a pointer coordinate can cover several minutes.
  const minute = Math.abs(value - tick) * width < minutesPerDay ? tick : Math.round(value)
  return Math.min(minutesPerDay - 1, Math.max(0, minute))
}

export function Timeline({ timeline }: { timeline: ReturnType<typeof useTimeline> }) {
  const { ar } = useLanguage()
  const { now, setNow, mode, setMode, speed, setSpeed } = timeline
  const slider = useRef<HTMLInputElement>(null)
  const [hover, setHover] = useState<number>()
  function seek(minute: number) {
    setMode('paused')
    setNow(Math.floor(now / day) * day + minute * 60000)
  }

  const playing = mode === 'playing'
  const action = playing ? (ar ? 'إيقاف مؤقت' : 'Pause') : ar ? 'تشغيل اليوم' : 'Play a day'
  const live = mode === 'live'
  const d = new Date(now)
  const fraction = (now % day) / day
  const utc = d.toISOString().slice(11, 19)
  return (
    <footer>
      <div className="time-stamp">
        <div dir="ltr">
          {utc} <span>UTC</span>
        </div>
        <small>
          {d.toLocaleDateString(ar ? arabicLocale : 'en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            weekday: ar ? undefined : 'short',
            timeZone: 'UTC',
          })}
        </small>
      </div>
      <button
        aria-pressed={live}
        className="live"
        title={ar ? 'العودة إلى الوقت الحالي' : 'Return to real time'}
        onClick={() => {
          setNow(Date.now())
          setMode('live')
        }}
      >
        <i />
        {ar ? (live ? 'مباشر' : 'الآن') : live ? 'Live' : 'Go live'}
      </button>
      <div className="transport">
        <button
          className="play"
          title={action}
          aria-label={action}
          onClick={() => setMode(playing ? 'paused' : 'playing')}
        >
          {playing ? <Pause weight="fill" /> : <Play weight="fill" />}
        </button>
        <label className="speed" dir="ltr">
          {speed}× <CaretDown size={12} />
          <select
            aria-label={ar ? 'سرعة التشغيل' : 'Playback speed'}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
          >
            {[60, 300, 600, 1800, 3600].map((x) => (
              <option key={x} value={x}>
                {x}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <div
        className="track"
        dir="ltr"
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return
          event.preventDefault()
          slider.current?.focus({ preventScroll: true })
          event.currentTarget.setPointerCapture(event.pointerId)
          const minute = minuteAt(event)
          setHover(minute)
          seek(minute)
        }}
        onPointerMove={(event) => {
          if (!event.isPrimary) return
          const minute = minuteAt(event)
          setHover(minute)
          if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(minute)
        }}
        onPointerUp={(event) => {
          if (event.pointerType !== 'mouse') setHover(undefined)
        }}
        onPointerCancel={() => setHover(undefined)}
        onPointerLeave={() => setHover(undefined)}
      >
        <div className="time-ruler" aria-hidden>
          {marks}
          <div className="time-rail">
            <div className="time-progress" style={{ width: percentage(fraction) }} />
          </div>
          {hover !== undefined && (
            <>
              <div className="time-guide" style={{ left: percentage(hover / minutesPerDay) }} />
              <span
                className="time-preview"
                style={{ left: `clamp(41px, ${percentage(hover / minutesPerDay)}, 100% - 41px)` }}
              >
                {twoDigits(Math.floor(hover / 60))}:{twoDigits(hover % 60)} UTC
              </span>
            </>
          )}
        </div>
        <input
          ref={slider}
          type="range"
          min={0}
          max={minutesPerDay - 1}
          value={Math.floor((now % day) / 60000)}
          aria-label={ar ? 'الوقت بالتوقيت العالمي المنسق' : 'Time of day in UTC'}
          aria-valuetext={utc + ' UTC'}
          onChange={(event) => seek(event.currentTarget.valueAsNumber)}
          onKeyDown={() => setHover(undefined)}
          onBlur={() => setHover(undefined)}
        />
      </div>
    </footer>
  )
}
