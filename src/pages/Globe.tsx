import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowsLeftRight,
  FilmSlate,
  GearSix,
  Info,
  MagnifyingGlass,
} from '@phosphor-icons/react'
import { cities, cityName, prepareSearch, type City } from '../data/cities'
import { loadWorld } from '../data/world'
import { worldEvents } from '../lib/worldEvents'
import { prayers, type Prayer, type PrayerEvent } from '../lib/prayers'
import { colors, prayerName } from '../lib/format'
import { useLanguage } from '../lib/language'
import { Details, EventList } from '../components/CityPanel'
import { useTimeline } from '../components/useTimeline'
import { Cinematic } from '../components/Cinematic'
import { itinerary } from '../lib/itinerary'
import { stopAt, type Tour } from '../components/globe/cinema'
import { Timeline } from '../components/Timeline'
import { About, Dialog, Search } from '../components/Dialog'
import Starfield from '../components/Starfield'

const GlobeViewer = lazy(() => import('../components/globe/GlobeViewer'))
const populationOrder = new Map(cities.map((city, i) => [city, i]))

type Modal = 'search' | 'about' | 'settings' | 'list'
type Setting = 'miles' | 'twelve' | 'motion' | 'atmosphere'

function preferences() {
  const defaults = {
    miles: false,
    atmosphere: true,
    twelve: false,
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  }
  try {
    const value = JSON.parse(localStorage.getItem('prayer-globe-v1') ?? '{}')
    for (const key of Object.keys(defaults) as Setting[])
      if (typeof value[key] === 'boolean') defaults[key] = value[key]
  } catch {
    /* Storage is optional. */
  }
  return defaults
}

// Surface a range of prayers and countries in the compact feed.
function sample(calls: PrayerEvent[]) {
  const result = new Set<PrayerEvent>()
  const ranked = [...calls].sort(
    (a, b) => (populationOrder.get(a.city) ?? Infinity) - (populationOrder.get(b.city) ?? Infinity),
  )
  for (const field of ['prayer', 'country', 'city'] as const) {
    const key = (e: PrayerEvent) =>
      field === 'prayer' ? e.prayer : field === 'country' ? e.city.code : e.city.id
    const seen = new Set([...result].map(key))
    for (const call of ranked) {
      if (result.size === 5) break
      if (!seen.has(key(call))) result.add(call)
      seen.add(key(call))
    }
  }
  return [...result].sort((a, b) => prayers.indexOf(a.prayer) - prayers.indexOf(b.prayer))
}

function placeCount(n: number, ar: boolean) {
  const count = n.toLocaleString('en-US')
  if (!ar) return count + (n === 1 ? ' place' : ' places')
  if (n === 1) return 'موقع واحد'
  if (n === 2) return 'موقعان'
  return count + (n % 100 >= 3 && n % 100 <= 10 ? ' مواقع' : ' موقعًا')
}

export default function Globe() {
  const { ar, setLanguage } = useLanguage()
  const [tour, setTour] = useState<Tour | null>(null)
  const launch = useRef<HTMLButtonElement>(null)
  const progress = useRef<HTMLDivElement>(null)
  const timeline = useTimeline(!!tour)
  const { now, mode } = timeline
  const [settings, setSettings] = useState(preferences)
  const { twelve, motion, miles } = settings
  const [atlas, setAtlas] = useState<City[]>(cities)
  const [unavailable, setUnavailable] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    loadWorld().then(
      (world) => {
        if (!active) return
        setAtlas(world)
        prepareSearch(world)
      },
      () => {
        if (active) setUnavailable(true)
      },
    )
    return () => {
      active = false
    }
  }, [attempt])
  const [snapshot, setSnapshot] = useState<{ calls: PrayerEvent[]; at: number }>({ calls: [], at: 0 })
  const [limit, setLimit] = useState(50)
  const [modal, setModal] = useState<Modal>()
  const panel = useRef<HTMLElement>(null)
  const [edit, setEdit] = useState<number>()
  const [selected, setSelected] = useState<City[]>([])
  const [compare, setCompare] = useState(false)
  const [filter, setFilter] = useState<Prayer | null>(null)
  const [hover, setHover] = useState<City>()
  const [immersive, setImmersive] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const viewing = selected.length > 0 || compare
  function startTour(prayer: Prayer) {
    const point = tour ? tour.route[tour.index].time : now
    const route = itinerary(point, prayer)
    if (!route.length) return
    setHover(undefined)
    setTour({ route, index: stopAt(route, point), paused: tour?.paused ?? false })
  }
  const step = useCallback((direction: number) => {
    setTour((t) => t && { ...t, index: (t.index + direction + t.route.length) % t.route.length })
  }, [])
  const toggle = useCallback(() => setTour((t) => t && { ...t, paused: !t.paused }), [])
  function exit() {
    if (mode === 'live') timeline.setNow(Date.now())
    setTour(null)
    requestAnimationFrame(() => launch.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    panel.current?.scrollTo(0, 0)
  }, [selected, mobileOpen])
  const minute = Math.floor(now / 60000)
  const { calls, next } = useMemo(() => worldEvents(atlas, minute * 60000, filter), [atlas, minute, filter])
  const featured = useMemo(() => sample(calls), [calls])
  const closePanel = useCallback(() => {
    setSelected([])
    setCompare(false)
    setMobileOpen(false)
  }, [])
  const closeDialog = () => {
    setModal(undefined)
    setHover(undefined)
  }
  const search = useCallback((index?: number) => {
    setEdit(index)
    setModal('search')
  }, [])
  function choose(city: City, index?: number, fromGlobe = false) {
    closeDialog()
    if (index !== undefined) {
      const places = [...selected]
      places[index] = city
      setSelected(places)
      if (compare && !selected.length) search(1)
    } else if (fromGlobe && selected.length === 1 && selected[0] !== city) {
      setCompare(true)
      setSelected([selected[0], city])
    } else if (compare && selected.length < 2 && !selected.includes(city)) setSelected([...selected, city])
    else if (compare && selected.includes(city)) setSelected([...selected])
    else {
      setSelected([city])
      setCompare(false)
    }
    setImmersive(false)
    setMobileOpen(true)
  }
  function startCompare() {
    setImmersive(false)
    if (selected.length === 2) {
      closePanel()
      return
    }
    setCompare(true)
    setMobileOpen(true)
    search(selected.length)
  }
  function change(k: Setting) {
    const prefs = { ...settings, [k]: !settings[k] }
    setSettings(prefs)
    try {
      localStorage.setItem('prayer-globe-v1', JSON.stringify(prefs))
    } catch {
      /* Browsing privately */
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal || tour) return
      if (e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault()
        search(compare && selected.length < 2 ? selected.length : undefined)
      } else if (e.key === 'Escape') {
        if (immersive) setImmersive(false)
        else if (viewing) closePanel()
        else if (mobileOpen) setMobileOpen(false)
        else setFilter(null)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, tour, compare, selected.length, viewing, immersive, closePanel, mobileOpen, search])
  const heading = filter ? prayerName(filter, ar) : ar ? 'الأذان' : 'Adhan'
  const feed = { choose: (c: City) => choose(c), hover: setHover, twelve }
  const panelTitle = ar
    ? mode === 'live'
      ? heading + ' الآن'
      : 'معاينة ' + heading
    : heading + (mode === 'live' ? ' now' : ' preview')
  const searchTitle = ar ? 'البحث عن مدينة' : 'Search cities'
  const aboutTitle = ar ? 'عن عالم الأذان' : 'About Prayer Globe'
  const settingsTitle = ar ? 'الإعدادات' : 'Settings'
  return (
    <div
      className={[
        'app',
        tour ? 'cinema' : '',
        immersive ? 'immersive' : '',
        viewing ? 'viewing' : '',
        mobileOpen ? 'opened' : '',
        mode !== 'live' ? 'previewing' : '',
        motion ? '' : 'still',
      ].join(' ')}
    >
      <Starfield />
      {!tour && (
        <header>
          <button
            className="brand"
            onClick={() => {
              closePanel()
              setFilter(null)
              setImmersive(false)
            }}
            aria-label={ar ? 'عالم الأذان، الصفحة الرئيسية' : 'Prayer Globe home'}
          >
            <img src="./mark.svg?v=2" alt="" />
            {ar ? 'عالم الأذان' : 'Prayer Globe'}
          </button>
          <nav aria-label={ar ? 'استكشف' : 'Explore'}>
            <button
              className="search-button"
              onClick={() => search(compare && selected.length < 2 ? selected.length : undefined)}
              aria-label={searchTitle}
            >
              <MagnifyingGlass />
              <span>{searchTitle}</span>
              <kbd>/</kbd>
            </button>
            <button className="compare-button" onClick={startCompare}>
              <ArrowsLeftRight weight="bold" />
              {selected.length === 2 ? (
                ar ? (
                  'مسح'
                ) : (
                  'Clear'
                )
              ) : (
                <>
                  {ar ? 'مقارنة' : 'Compare'}
                  <span>{ar ? ' المدن' : ' cities'}</span>
                </>
              )}
            </button>
            <button
              className="cinema-button"
              ref={launch}
              aria-label={ar ? 'جولة سينمائية' : 'Cinematic mode'}
              title={ar ? 'تتبّع موجة الأذان' : 'Follow a prayer wave'}
              onClick={() => startTour(filter ?? 'Maghrib')}
            >
              <FilmSlate size={19} />
              <span>{ar ? 'جولة سينمائية' : 'Cinematic'}</span>
            </button>
            <span className="sep" />
            <button
              className="language"
              lang={ar ? 'en' : 'ar'}
              title={ar ? 'Switch to English' : 'التبديل إلى العربية'}
              aria-label={ar ? 'English' : 'العربية'}
              onClick={() => setLanguage(ar ? 'en' : 'ar')}
            >
              {ar ? 'EN' : 'عربي'}
            </button>
            <button
              className="plain"
              aria-label={settingsTitle}
              title={settingsTitle}
              onClick={() => setModal('settings')}
            >
              <GearSix />
            </button>
            <button
              className="plain"
              aria-label={aboutTitle}
              title={ar ? 'عن التطبيق' : 'About'}
              onClick={() => setModal('about')}
            >
              <Info />
            </button>
          </nav>
        </header>
      )}
      <main>
        <div className="stage">
          <Suspense
            fallback={<div className="loading">{ar ? 'جارٍ تحميل الخريطة…' : 'Mapping the world…'}</div>}
          >
            <GlobeViewer
              tour={tour}
              advance={step}
              progress={progress}
              selected={selected}
              hover={hover}
              calls={calls}
              atlas={atlas}
              rate={mode === 'playing' ? timeline.speed : 0}
              now={now}
              filter={filter}
              onChoose={(city) => choose(city, undefined, true)}
              twelve={twelve}
              motion={motion}
              atmosphere={settings.atmosphere}
              immersive={immersive}
              onExpand={() => setImmersive(!immersive)}
            />
          </Suspense>
          {!tour && (
            <div className="legend" role="group" aria-label={ar ? 'اختر موجة الصلاة' : 'Filter prayer waves'}>
              {prayers.map((prayer) => (
                <button
                  key={prayer}
                  onClick={() => setFilter(filter === prayer ? null : prayer)}
                  aria-pressed={filter === prayer}
                  title={
                    filter === prayer
                      ? ar
                        ? 'عرض كل الصلوات'
                        : 'Show all prayers'
                      : ar
                        ? 'عرض ' + prayerName(prayer, true) + ' فقط'
                        : 'Show only ' + prayer
                  }
                  className={filter && filter !== prayer ? 'muted' : ''}
                >
                  <i style={{ background: colors[prayer], color: colors[prayer] }} />
                  {prayerName(prayer, ar)}
                </button>
              ))}
            </div>
          )}
        </div>
        {!tour && !immersive && (
          <aside ref={panel} className={viewing ? 'selected' : ''}>
            <button
              className="handle"
              aria-label={
                mobileOpen ? (ar ? 'طي اللوحة' : 'Collapse panel') : ar ? 'توسيع اللوحة' : 'Expand panel'
              }
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              <i />
            </button>
            {viewing ? (
              <Details
                {...{ selected, now, twelve, miles, compare }}
                onEdit={search}
                onClose={closePanel}
                onCompare={startCompare}
                onSwap={() => setSelected([selected[1], selected[0]])}
                onBack={() => {
                  setSelected([selected[0]])
                  setCompare(false)
                }}
              />
            ) : (
              <div className="now">
                <div className="feed-heading">
                  <h1>
                    {panelTitle}{' '}
                    <span className="signal" aria-hidden>
                      {Array.from({ length: 7 }, (_, i) => (
                        <i key={i} style={{ animationDelay: -i * 0.38 + 's' }} />
                      ))}
                    </span>
                  </h1>
                  <p>
                    {atlas === cities
                      ? unavailable
                        ? ar
                          ? 'أطلس مصغّر · تغطية محدودة'
                          : 'Starter atlas · Limited coverage'
                        : ar
                          ? 'جارٍ تحميل الأطلس…'
                          : 'Loading world atlas…'
                      : placeCount(calls.length, ar) + (ar ? ' في آخر 5 دقائق' : ' in the last 5 min')}
                  </p>
                </div>
                <EventList events={featured} {...feed} />
                {calls.length > 0 ? (
                  <button
                    className="see-all"
                    onClick={() => {
                      setSnapshot({ calls, at: now })
                      setLimit(50)
                      setModal('list')
                    }}
                  >
                    {ar ? 'عرض الكل' : 'View all'}
                    {ar ? <ArrowLeft /> : <ArrowRight />}
                  </button>
                ) : (
                  <p className="caption">
                    {next ? (
                      ar ? (
                        <>
                          التالي في <bdi>{cityName(next.city, true)}</bdi> بعد {next.time / 60000 - minute} د
                        </>
                      ) : (
                        'Coming up in ' + next.city.name + ' in ' + (next.time / 60000 - minute) + ' min'
                      )
                    ) : ar ? (
                      'لم يحن وقت هذه الصلاة مؤخرًا.'
                    ) : (
                      'No recent calls for this prayer.'
                    )}
                  </p>
                )}
              </div>
            )}
          </aside>
        )}
      </main>
      {tour ? (
        <Cinematic
          tour={tour}
          twelve={twelve}
          exit={exit}
          toggle={toggle}
          step={step}
          change={startTour}
          progress={progress}
        />
      ) : (
        <Timeline timeline={timeline} />
      )}
      {modal === 'search' && (
        <Dialog
          close={closeDialog}
          title={
            edit !== undefined && compare
              ? ar
                ? edit
                  ? 'اختر المدينة الثانية'
                  : 'اختر المدينة الأولى'
                : 'Select ' + (edit ? 'second' : 'first') + ' city'
              : searchTitle
          }
        >
          <Search
            key={edit}
            atlas={atlas}
            unavailable={unavailable}
            retry={() => {
              setUnavailable(false)
              retry((a) => a + 1)
            }}
            now={now}
            twelve={twelve}
            select={(city) => choose(city, edit)}
            exclude={edit === undefined ? undefined : selected[1 - edit]}
          />
        </Dialog>
      )}
      {modal === 'list' && (
        <Dialog close={closeDialog} title={panelTitle}>
          <p className="caption">
            {placeCount(snapshot.calls.length, ar)}
            {ar ? ' · خلال الدقائق الخمس المنتهية عند ' : ' · Five minutes ending at '}
            <bdi dir="ltr">{new Date(snapshot.at).toISOString().slice(11, 16)} UTC</bdi>
            {ar ? ' · الأوقات أدناه محلية' : ' · Local times below'}
          </p>
          <EventList events={snapshot.calls.slice(0, limit)} {...feed} />
          {snapshot.calls.length > limit && (
            <button className="primary" onClick={() => setLimit((n) => n + 50)}>
              {ar ? 'عرض المزيد من المواقع' : 'Show more places'}
            </button>
          )}
        </Dialog>
      )}
      {modal === 'about' && (
        <Dialog close={closeDialog} title={aboutTitle}>
          <About atlas={atlas} />
        </Dialog>
      )}
      {modal === 'settings' && (
        <Dialog close={closeDialog} title={ar ? 'إعدادات العرض' : 'Display settings'}>
          {(['twelve', 'miles', 'atmosphere', 'motion'] as const).map((key) => (
            <button
              key={key}
              role="switch"
              aria-checked={settings[key]}
              className="setting"
              onClick={() => change(key)}
            >
              {
                {
                  twelve: ar ? 'التوقيت المحلي بنظام 12 ساعة' : '12-hour local time',
                  miles: ar ? 'المسافة بالأميال' : 'Distance in miles',
                  atmosphere: ar ? 'تأثيرات الغلاف الجوي' : 'Atmospheric effects',
                  motion: ar ? 'الحركة والدوران التلقائي' : 'Motion and auto-rotation',
                }[key]
              }
              <i />
            </button>
          ))}
          <p className="caption">
            {ar ? 'تُحفظ تفضيلاتك على هذا الجهاز.' : 'Preferences are stored on this device.'}
          </p>
        </Dialog>
      )}
    </div>
  )
}
