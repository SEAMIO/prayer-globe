import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowsIn, ArrowsOut, Crosshair, Minus, Plus, Sphere } from '@phosphor-icons/react'
import { area, cityName, type City } from '../../data/cities'
import { solarFronts, rowForLatitude } from '../../lib/solarCurves'
import { type Prayer, type PrayerEvent } from '../../lib/prayers'
import { clock } from '../../lib/format'
import { useLanguage } from '../../lib/language'
import { cityLights, shot, type Tour } from './cinema'
import { earth } from './earth'
import { arc, clamp, coords, projection, wrap, day, sunAt } from './utils/globePositionUtils'
import { wind } from './wind'
import { waves } from './waves'
import { markers, type Hit } from './markers'

interface Props {
  tour: Tour | null
  advance: (direction: number) => void
  progress: RefObject<HTMLDivElement>
  atlas: City[]
  selected: City[]
  hover?: City
  calls: PrayerEvent[]
  now: number
  rate: number
  filter: Prayer | null
  onChoose: (city: City) => void
  twelve: boolean
  motion: boolean
  atmosphere: boolean
  immersive: boolean
  onExpand: () => void
}

// Start west of sunset to frame both the illuminated and dark hemispheres.
const orbitDegreesPerSecond = 0.9
function overview({ now, filter }: Props) {
  const lng = filter
    ? wrap(solarFronts(now).longitude(rowForLatitude(20), filter))
    : wrap(sunAt(now).lng + 68)
  return { lat: 21, lng, zoom: 1 }
}

function targetFor(props: Props) {
  const { selected } = props
  if (selected.length === 2) {
    const middle = coords(arc(selected[0], selected[1])[60])
    return { ...middle, lat: clamp(middle.lat, -86, 86), zoom: 1 }
  }
  if (selected.length === 1) return { lat: selected[0].lat, lng: selected[0].lng, zoom: 1.045 }
  return overview(props)
}

function hitTest(labels: Hit[], hits: Hit[], selected: City[], x: number, y: number, touch: boolean) {
  const label = labels.find((l) => x >= l.x && y >= l.y && x <= l.x + l.w && y <= l.y + l.h)
  if (label) return label.city
  let best = touch ? 28 : 12
  let result: City | undefined
  // Selected markers are drawn above nearby towns. Prioritize their
  // visible disc even when the browser rounds a pointer to a whole pixel.
  let onSelection = false
  for (const mark of hits) {
    const distance = Math.hypot(mark.x + mark.w / 2 - x, mark.y + mark.h / 2 - y)
    const pinned = distance <= 6 && selected.includes(mark.city)
    if (pinned !== onSelection ? pinned : distance < best) {
      onSelection = pinned
      best = distance
      result = mark.city
    }
  }
  return result
}

function rotationHint(motion: boolean, spinning: boolean, ar: boolean) {
  if (!motion) return ar ? 'فعّل الحركة من الإعدادات' : 'Enable motion in Settings'
  if (spinning) return ar ? 'إيقاف الدوران' : 'Pause rotation'
  return ar ? 'بدء الدوران' : 'Start rotation'
}

export default function GlobeViewer(props: Props) {
  const { ar } = useLanguage()
  const zoomIn = ar ? 'تكبير' : 'Zoom in'
  const zoomOut = ar ? 'تصغير' : 'Zoom out'
  const recenter = ar ? 'إعادة التوسيط' : 'Recenter'
  const focusMode = ar ? 'وضع التركيز' : 'Focus mode'
  const leaveFocus = ar ? 'الخروج من وضع التركيز' : 'Exit focus mode'
  const host = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const follow = useRef(false)
  const state = useRef({ ...props, ar })
  const tick = useRef(0)
  const [initial] = useState(() => overview(props))
  const target = useRef(initial)
  const [autoRotate, setAutoRotate] = useState(true)
  const [spinInFocus, setSpinInFocus] = useState(false)
  const holdUntil = useRef(0)
  const clearPointer = useRef<() => void>(() => {})
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [tooltip, setTooltip] = useState<{ city: City; x: number; y: number }>()
  const spin = useRef(false)
  const { selected, filter } = props
  const focused = !!filter || selected.length > 0
  const spinning = props.motion && (focused ? spinInFocus : autoRotate)
  const [previous, setPrevious] = useState({ selected, filter })
  // A new destination takes over the camera from manual rotation.
  if (selected !== previous.selected || filter !== previous.filter) {
    setPrevious({ selected, filter })
    setSpinInFocus(false)
    setTooltip(undefined)
  }
  useEffect(() => {
    if (state.current.now !== props.now || state.current.rate !== props.rate) tick.current = performance.now()
    state.current = { ...props, ar }
  })
  useEffect(() => {
    spin.current = spinning
  }, [spinning])
  useEffect(() => {
    clearPointer.current()
    target.current = targetFor(state.current)
    holdUntil.current = 0
    follow.current = !!props.filter && !selected.length
  }, [selected, props.filter])
  const touring = !!props.tour
  useEffect(() => {
    clearPointer.current()
  }, [touring, props.immersive])
  const restCamera = useCallback(() => {
    holdUntil.current = performance.now() + 5000
  }, [])
  const zoom = useCallback(
    (amount: number) => {
      restCamera()
      target.current.zoom = clamp(target.current.zoom * amount, 0.72, 4.5)
      clearPointer.current()
    },
    [restCamera],
  )

  useEffect(() => {
    const el = host.current!
    const layer = overlay.current!
    const controller = new AbortController()
    const { signal } = controller
    const ctx = layer.getContext('2d')!
    let scene: Awaited<ReturnType<typeof earth>>
    earth(el, signal)
      .then((draw) => {
        scene = draw
        if (draw) setStatus('ready')
      })
      .catch(() => {
        if (!signal.aborted) setStatus('failed')
      })
    const view = { ...target.current }
    let w = 0,
      h = 0,
      dpr = 1,
      radius = 1
    let resized = true
    const resize = new ResizeObserver(([entry]) => {
      resized = true
      w = entry.contentRect.width
      h = entry.contentRect.height
      dpr = Math.min(2, window.devicePixelRatio || 1)
      layer.width = Math.round(w * dpr)
      layer.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    })
    resize.observe(el)
    let marks: ReturnType<typeof markers> = { hits: [], labels: [] }
    let hovered: City | undefined
    let pressed: City | undefined
    const pointers = new Map<number, { x: number; y: number }>()
    let moved = false,
      startX = 0,
      startY = 0
    function pinch() {
      const [a, b] = [...pointers.values()]
      return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    function cityAt(e: PointerEvent) {
      const rect = layer.getBoundingClientRect()
      return hitTest(
        marks.labels,
        marks.hits,
        state.current.selected,
        e.clientX - rect.left,
        e.clientY - rect.top,
        e.pointerType !== 'mouse',
      )
    }
    const clear = () => {
      hovered = undefined
      setTooltip(undefined)
      layer.style.cursor = 'grab'
    }
    clearPointer.current = clear
    layer.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== 0) return
        follow.current = false
        pressed = hovered ?? cityAt(e)
        clear()
        layer.setPointerCapture(e.pointerId)
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        startX = e.clientX
        startY = e.clientY
        moved = pointers.size > 1
        restCamera()
        layer.style.cursor = 'grabbing'
      },
      { signal },
    )
    layer.addEventListener(
      'pointermove',
      (e) => {
        const prev = pointers.get(e.pointerId)
        if (!prev) {
          if (e.pointerType !== 'mouse') return
          hovered = cityAt(e)
          if (hovered) {
            layer.style.cursor = 'pointer'
            const bounds = layer.getBoundingClientRect()
            setTooltip({
              city: hovered,
              x: clamp(e.clientX - bounds.left, 102, w - 102),
              y: clamp(e.clientY - bounds.top + 22, 4, h - 76),
            })
          } else clear()
          return
        }
        const len = pinch()
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (len) {
          zoom(pinch() / len)
          return
        }
        moved ||= Math.hypot(e.clientX - startX, e.clientY - startY) > 4
        if (!moved) return
        target.current.lng -= ((e.clientX - prev.x) * 74) / radius
        target.current.lat = clamp(target.current.lat + ((e.clientY - prev.y) * 74) / radius, -88, 88)
      },
      { signal },
    )
    layer.addEventListener(
      'pointerup',
      (e) => {
        restCamera()
        pointers.delete(e.pointerId)
        const city = pressed
        pressed = undefined
        if (!moved && city) state.current.onChoose(city)
        clear()
      },
      { signal },
    )
    layer.addEventListener(
      'pointercancel',
      (e) => {
        restCamera()
        pointers.delete(e.pointerId)
        clear()
      },
      { signal },
    )
    layer.addEventListener('pointerleave', clear, { signal })
    layer.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        clear()
        zoom(Math.exp(-clamp(e.deltaY, -100, 100) * 0.002))
      },
      { signal, passive: false },
    )
    layer.addEventListener(
      'keydown',
      (e) => {
        const dst = target.current
        switch (e.key) {
          case 'ArrowLeft':
            dst.lng -= 10
            break
          case 'ArrowRight':
            dst.lng += 10
            break
          case 'ArrowUp':
            dst.lat = clamp(dst.lat + 10, -88, 88)
            break
          case 'ArrowDown':
            dst.lat = clamp(dst.lat - 10, -88, 88)
            break
          case '+':
          case '=':
            zoom(1.25)
            break
          case '-':
            zoom(0.8)
            break
          case 'Home':
            target.current = targetFor(state.current)
            break
          default:
            return
        }
        clear()
        if (e.key === 'Home') setSpinInFocus(false)
        follow.current = e.key === 'Home' && !!state.current.filter && !state.current.selected.length
        restCamera()
        e.preventDefault()
      },
      { signal },
    )
    let id: number,
      last = 0
    // Browsers suspend animation callbacks in background tabs. Exclude
    // that interval so returning to the tour never skips a city.
    document.addEventListener(
      'visibilitychange',
      () => {
        last = performance.now()
      },
      { signal },
    )
    let seconds = 0
    let clip: Tour | null = null
    let age = 0,
      filmSeconds = 0,
      finished = false
    let lastCalls: PrayerEvent[] | undefined
    let lastClock = -1,
      lastView = ''
    // Keep label measurements and hit boxes in sync when a font arrives
    // after a still frame. Redraw without restarting the camera.
    document.fonts.addEventListener(
      'loadingdone',
      () => {
        lastClock = -1
      },
      { signal },
    )
    let pair: City[] | undefined
    let route: ReturnType<typeof arc> = []
    function frame(stamp: number) {
      id = requestAnimationFrame(frame)
      const s = state.current
      // Limit jumps during interactive rotation, but a cinematic flight
      // follows elapsed time even when rendering below ten frames a second.
      const dt = s.tour ? stamp - last : Math.min(100, stamp - last)
      if (!w || !h || dt < 15 || !scene || document.hidden) return
      if (s.tour) {
        // The film owns its own time, pose and light. Leave the interactive
        // camera untouched so exiting restores the user's view immediately.
        const tour = s.tour
        if (dt < 32 && !resized && clip === tour) return
        const cut = clip?.index !== tour.index || clip?.route !== tour.route
        if (!cut && clip?.paused && tour.paused && !resized) return
        const redraw = resized || cut || s.motion
        resized = false
        if (cut) {
          age = 0
          finished = false
        }
        if (!tour.paused && !cut && !clip?.paused) {
          age += dt / 1000
          if (s.motion) filmSeconds += dt / 1000
        }
        last = stamp
        clip = tour
        const frame = shot(tour, age, s.motion)
        if (s.progress.current) s.progress.current.style.transform = 'scaleX(' + frame.progress + ')'
        if (frame.progress >= 1 && !finished && !tour.paused) {
          finished = true
          s.advance(1)
        }
        if (!redraw) return
        const { lng, lat, zoom, now, from } = frame
        const r = Math.min(w * 0.46, h * 0.453) * zoom
        const project = projection(lng, lat, w / 2, h / 2, r)
        scene(lng, lat, r, now, layer.width, layer.height, dpr, filmSeconds, s.atmosphere)
        ctx.clearRect(0, 0, w, h)
        ctx.save()
        ctx.beginPath()
        ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2)
        ctx.clip()
        if (s.atmosphere && s.motion) wind(ctx, project, filmSeconds, r)
        waves(ctx, project, now, filmSeconds, from.prayer, r)
        cityLights(ctx, project, frame, filmSeconds, r)
        ctx.restore()
        return
      }
      if (clip) {
        clip = null
        lastClock = -1
        filmSeconds = 0
      }
      const dest = target.current
      if (follow.current && s.filter && !spin.current) dest.lng = overview(s).lng
      // Keep idle movement at 30 fps. Gestures and camera transitions use full speed.
      const cruising = spin.current && !hovered && !s.hover && !pointers.size && stamp >= holdUntil.current
      const settling =
        Math.abs(wrap(dest.lng - view.lng)) +
          Math.abs(dest.lat - view.lat) +
          Math.abs(dest.zoom - view.zoom) >
        0.35
      if (!pointers.size && !settling && dt < 32) return
      // Looking west makes the land rotate east, as seen from space.
      if (cruising) dest.lng = wrap(dest.lng - (orbitDegreesPerSecond * dt) / (1000 * dest.zoom))
      const dlng = wrap(dest.lng - view.lng)
      const changing =
        Math.abs(dlng) + Math.abs(dest.lat - view.lat) + Math.abs(dest.zoom - view.zoom) > 0.0001
      // With motion off, only refresh when the view or displayed time changes.
      if (!s.motion && !changing && !spin.current) {
        const key = [
          w,
          h,
          dpr,
          s.atmosphere,
          s.ar,
          s.filter,
          hovered?.id,
          s.hover?.id,
          ...s.selected.map((c) => c.id),
        ].join(':')
        if (!resized && lastClock === s.now && lastView === key && s.calls === lastCalls) return
        lastCalls = s.calls
        lastClock = s.now
        lastView = key
      } else lastClock = -1
      resized = false
      const ease = !s.motion || !changing ? 1 : 1 - Math.exp(-dt / (pointers.size ? 24 : 135))
      view.lng += dlng * ease
      view.lat += (dest.lat - view.lat) * ease
      view.zoom += (dest.zoom - view.zoom) * ease
      last = stamp
      if (s.motion) seconds += dt * 0.001
      const t = seconds
      radius = Math.min(w * 0.46, h * 0.453) * view.zoom
      const project = projection(view.lng, view.lat, w / 2, h / 2, radius)
      // Fill the gaps between UI clock ticks during accelerated playback.
      // Stop at midnight until React advances the matching date and city list.
      const elapsed = s.motion ? clamp(stamp - tick.current, 0, 60) * s.rate : 0
      const moment = s.now + Math.min(day - 1 - (s.now % day), elapsed)
      scene(view.lng, view.lat, radius, moment, layer.width, layer.height, dpr, t, s.atmosphere)
      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2)
      ctx.clip()
      if (s.atmosphere && s.motion) wind(ctx, project, t, radius)
      waves(ctx, project, moment, t, s.filter, radius)
      if (pair !== s.selected) {
        pair = s.selected
        route = pair.length === 2 ? arc(pair[0], pair[1]) : []
      }
      if (route.length) {
        ctx.strokeStyle = '#ffe0a6'
        ctx.lineWidth = 2
        ctx.setLineDash([6, 4])
        ctx.lineDashOffset = -t * 9
        ctx.beginPath()
        let connected = false
        for (const v of route) {
          const { x, y, z } = project(v)
          if (z > 0) {
            if (connected) ctx.lineTo(x, y)
            else ctx.moveTo(x, y)
          }
          connected = z > 0
        }
        ctx.stroke()
      }
      ctx.restore()
      marks = markers(
        ctx,
        project,
        s.selected,
        s.calls,
        hovered ?? s.hover,
        t,
        w,
        h,
        view.zoom,
        s.atlas,
        s.ar,
      )
    }
    id = requestAnimationFrame(frame)
    return () => {
      controller.abort()
      resize.disconnect()
      cancelAnimationFrame(id)
    }
  }, [restCamera, zoom])
  return (
    <>
      <div className="earth-host" ref={host}>
        <canvas
          ref={overlay}
          tabIndex={touring ? -1 : 0}
          aria-hidden={touring}
          aria-label={
            ar
              ? 'عالم الأذان. استخدم الأسهم لتدوير الكرة الأرضية، ومفتاحي الجمع والطرح للتكبير والتصغير، أو ابحث عن مدينة.'
              : 'Prayer globe. Use arrow keys to rotate, plus or minus to zoom, or search for a city.'
          }
        />
        {status === 'loading' && (
          <div className="loading">{ar ? 'جارٍ تحميل الخريطة…' : 'Mapping the world…'}</div>
        )}
        {status === 'failed' && (
          <p className="loading">
            {ar
              ? 'تعذّر تحميل صور الأرض. ابحث عن مدينة لعرض مواقيت الصلاة.'
              : 'Earth imagery unavailable. Search for a city to see prayer times.'}
          </p>
        )}
        {tooltip && (
          <div className="tooltip" style={{ left: tooltip.x, top: tooltip.y, width: 'max-content' }}>
            <b dir="auto">{cityName(tooltip.city, ar)}</b> ·{' '}
            <bdi dir="ltr">{clock(props.now, tooltip.city.zone, props.twelve, ar)}</bdi>
            <br />
            <bdi>{area(tooltip.city, ar)}</bdi>
          </div>
        )}
      </div>
      {!touring && (
        <div className="map-tools">
          <div className="cluster">
            <button aria-label={zoomIn} title={zoomIn} onClick={() => zoom(1.3)}>
              <Plus />
            </button>
            <button aria-label={zoomOut} title={zoomOut} onClick={() => zoom(1 / 1.3)}>
              <Minus />
            </button>
          </div>
          <button
            aria-label={recenter}
            title={recenter}
            onClick={() => {
              clearPointer.current()
              setSpinInFocus(false)
              target.current = targetFor(props)
              follow.current = !!props.filter && !props.selected.length
              restCamera()
            }}
          >
            <Crosshair />
          </button>
          <button
            aria-label={ar ? 'الدوران التلقائي' : 'Auto-rotate'}
            disabled={!props.motion}
            title={rotationHint(props.motion, spinning, ar)}
            aria-pressed={spinning}
            onClick={() => {
              clearPointer.current()
              follow.current = false
              holdUntil.current = 0
              if (focused) setSpinInFocus(!spinning)
              else setAutoRotate(!spinning)
            }}
          >
            <Sphere />
          </button>
          <button
            aria-label={props.immersive ? leaveFocus : focusMode}
            title={ar ? (props.immersive ? leaveFocus : focusMode) : 'Toggle focus mode'}
            onClick={props.onExpand}
          >
            {props.immersive ? <ArrowsIn /> : <ArrowsOut />}
          </button>
        </div>
      )}
    </>
  )
}
