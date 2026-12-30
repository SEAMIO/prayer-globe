import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { area, cityName, cities, searchCities, type City } from '../data/cities'
import { CustomPlace } from './CustomPlace'
import { worldCount, countryCount } from '../data/world'
import { clock } from '../lib/format'
import { useLanguage } from '../lib/language'

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const { ar } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    const opener = document.activeElement
    el.showModal()
    el.querySelector('input')?.focus()
    return () => {
      el.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 id="dialog-title">{title}</h2>
          <button className="plain" aria-label={ar ? 'إغلاق' : 'Close'} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

function resultCount(count: number, ar: boolean) {
  const number = count.toLocaleString('en-US')
  if (!ar) return number + (count === 1 ? ' result' : ' results')
  if (count === 0) return 'لا نتائج'
  if (count === 1) return 'نتيجة واحدة'
  if (count === 2) return 'نتيجتان'
  return number + (count % 100 >= 3 && count % 100 <= 10 ? ' نتائج' : ' نتيجة')
}

export function Search({
  atlas,
  unavailable,
  retry,
  now,
  twelve,
  select,
  exclude,
}: {
  atlas: City[]
  unavailable: boolean
  retry: () => void
  now: number
  twelve: boolean
  select: (city: City) => void
  exclude?: City
}) {
  const { ar } = useLanguage()
  const [coordinates, setCoordinates] = useState(false)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(20)
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const results = useMemo(() => {
    const matches = searchCities(query, atlas)
    if (!exclude) return matches
    return matches.filter(
      (c) => c.lat !== exclude.lat || (Math.abs(c.lat) !== 90 && Math.abs(c.lng - exclude.lng) % 360 !== 0),
    )
  }, [query, atlas, exclude])
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index])
  function resultsSummary() {
    if (query) return resultCount(results.length, ar)
    if (atlas !== cities) return atlas.length.toLocaleString('en-US') + (ar ? ' موقع' : ' places')
    if (unavailable) return ar ? 'تغطية محدودة' : 'Limited coverage'
    return ar ? 'جارٍ تحميل الأطلس…' : 'Loading world atlas…'
  }

  if (coordinates)
    return (
      <>
        <button className="place-link" onClick={() => setCoordinates(false)}>
          {ar ? '→ البحث بالاسم' : '← Search by name'}
        </button>
        <CustomPlace cities={atlas} select={select} exclude={exclude} />
      </>
    )
  return (
    <>
      <label className="search-field">
        <MagnifyingGlass size={20} />
        <input
          type="search"
          autoFocus
          dir={query ? 'auto' : undefined}
          aria-label={ar ? 'المدينة أو الدولة' : 'City or country'}
          placeholder={ar ? 'ابحث عن مدينة أو دولة' : 'Search by city or country'}
          value={query}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded
          aria-controls="results"
          aria-activedescendant={results.length ? 'result' + index : undefined}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
            setLimit(20)
            list.current?.scrollTo(0, 0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && results[index]) {
              // The dialog restores focus to its opener. Consume Enter so
              // the same keystroke cannot activate that button a second time.
              e.preventDefault()
              select(results[index])
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex((i) => Math.max(0, Math.min(i + (e.key === 'ArrowDown' ? 1 : -1), results.length - 1)))
              if (index >= limit - 1) setLimit((l) => l + 20)
            }
          }}
        />
      </label>
      <div className="search-options">
        <span>{resultsSummary()} </span>
        <button className="place-link" onClick={() => setCoordinates(true)}>
          {ar ? 'إدخال الإحداثيات' : 'Use coordinates'}
        </button>
      </div>
      {unavailable && (
        <p className="caption">
          {ar ? 'يتوفّر الأطلس المختصر فقط حاليًا.' : 'Only the starter atlas is available.'}{' '}
          <button className="place-link" onClick={retry}>
            {ar ? 'إعادة التحميل' : 'Retry download'}
          </button>
        </p>
      )}
      <div className="results" ref={list} role="listbox" id="results" aria-label={ar ? 'المدن' : 'Cities'}>
        {results.slice(0, limit).map((c, i) => (
          <button
            id={'result' + i}
            key={c.id}
            role="option"
            tabIndex={-1}
            aria-selected={i === index}
            onClick={() => select(c)}
            onMouseMove={() => setIndex(i)}
          >
            <span>
              <bdi>{cityName(c, ar)}</bdi>
              <small>{area(c, ar)}</small>
            </span>
            <span className="shrink-0 whitespace-nowrap" dir="ltr">
              {clock(now, c.zone, twelve, ar)}
            </span>
          </button>
        ))}
        {!results.length && (
          <p>
            {atlas === cities && !unavailable
              ? ar
                ? 'جارٍ البحث في الأطلس…'
                : 'Searching the world atlas…'
              : ar
                ? 'لم نجد مدينة بهذا الاسم. جرّب كتابة الاسم بطريقة أخرى أو أدخل الإحداثيات.'
                : 'No matching city. Try another spelling or enter coordinates.'}
          </p>
        )}
        {results.length > limit && (
          <button onClick={() => setLimit((l) => l + 40)}>
            {ar ? 'عرض المزيد من المدن' : 'Show more cities'}
          </button>
        )}
      </div>
    </>
  )
}

export function About({ atlas }: { atlas: City[] }) {
  const { ar } = useLanguage()
  if (ar)
    return (
      <div className="copy">
        <p>
          يربط كل خط مضيء بين الأماكن التي يحين فيها موعد الصلاة في اللحظة نفسها. اختر صلاة لتتبع موجتها غربًا.
          اسحب شريط الوقت لاختيار لحظة بالتوقيت العالمي المنسّق (UTC)، أو اضغط على زر التشغيل لمشاهدة يوم كامل.
        </p>
        <p>
          تتشكّل الخطوط بحسب موضع الشمس، وتحدّد المنطقة الزمنية ما تعرضه الساعة المحلية. يتبع الظهر زوال الشمس،
          والمغرب غروبها، والعصر طول الظل، والفجر والعشاء ضوء الشفق. وقد تختفي بعض الموجات قرب القطبين حين لا
          تشرق الشمس أو لا تغرب.
        </p>
        <p>
          اختر «جولة سينمائية» لتتبع موجة الصلاة من مدينة إلى أخرى. تبدأ الجولة بالمغرب ما لم تختر صلاة أخرى.
          يمرّ اليوم بسرعة ويظهر موعد الصلاة بالتوقيت المحلي لكل مدينة. يمكنك إيقاف الجولة مؤقتًا أو التنقّل بين
          المدن بالسهمين.
        </p>
        <p>
          تشير الحلقات إلى أماكن دخل فيها وقت الصلاة خلال الدقائق الخمس الماضية. تعرض القائمة تقديرات مستمدّة
          من الموجات. اختر موقعًا لحساب مواقيته من إحداثياته. قد تختلف هذه التقديرات عن بعضها وعن تقاويم
          المساجد المحلية.
        </p>
        <p>
          يضمّ الأطلس {worldCount.toLocaleString('en-US')} مدينة وبلدة وحيًا في {countryCount} دولة وإقليمًا.
          {atlas.length !== worldCount &&
            ' يتوفّر على جهازك حاليًا ' + atlas.length.toLocaleString('en-US') + ' موقع.'}{' '}
          لأي موقع آخر، اختر «إدخال الإحداثيات» في البحث وتحقّق من المنطقة الزمنية.
        </p>
        <p>
          يتعاقب الليل والنهار على الكرة الأرضية وفق الوقت المعروض على الشريط. تدور الكرة ببطء حتى تختار مدينة
          أو تتبع موجة صلاة. اضغط على رمز الكرة لإيقاف الدوران. السحب ومسارات الرياح وتموّجات المحيط مؤثّرات
          توضيحية.
        </p>
        <h3>كيف نحسب المواقيت؟</h3>
        <p>
          نحسب المواقيت بمكتبة <bdi>Adhan</bdi> وفق طريقة رابطة العالم الإسلامي. تبلغ زاوية الفجر 18 درجة
          والعشاء 17 درجة، ونحسب العصر حسب رأي الجمهور. في الليالي القصيرة نعتمد قاعدة زاوية الشفق. تعني
          الشرطة (—) تعذّر تحديد الوقت. لا يرصد «عالم الأذان» البثّ الفعلي من المساجد.
        </p>
        <p>
          اختر مدينتين على الكرة الأرضية أو عبر البحث لمعرفة أقصر مسافة بينهما على سطح الأرض وفارق توقيت
          المدينة الثانية عن الأولى. يعرض كل عمود التاريخ المحلي لمدينته، وتشير علامة <bdi dir="ltr">+1</bdi>{' '}
          إلى اليوم التالي.
        </p>
        <h3>المصادر والتراخيص</h3>
        <p>
          بيانات المدن مقتبسة من <a href="https://www.geonames.org/">GeoNames</a>، وصور الأرض ليلًا ونهارًا
          والسحب من <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>، مع تعديلات
          على الإضاءة والألوان. كلا المصدرين متاح بموجب ترخيص{' '}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. مصدر الحدود هو{' '}
          <bdi>Natural Earth</bdi> عبر <bdi>World Atlas</bdi>.
        </p>
      </div>
    )

  return (
    <div className="copy">
      <p>
        Each bright line connects places where the same prayer begins at that moment. Tap a prayer to follow
        its wave west. Drag the UTC ruler to choose a time or press Play to watch a day unfold.
      </p>
      <p>
        The curves follow the Sun. Time zones change the local clock labels. Dhuhr follows solar noon, Maghrib
        traces sunset and Asr bends with the length of shadows. Fajr and Isha follow twilight. Near the poles
        a wave can fade out when the Sun never rises or sets.
      </p>
      <p>
        Cinematic mode follows the selected prayer around the world, starting with Maghrib if you haven’t
        chosen one. The tour previews the day at an accelerated pace. Each city shows its own local prayer
        time. Pause the tour or use the arrows to move between cities.
      </p>
      <p>
        Rings group places where a prayer began in the last five minutes. The feed estimates times from the
        waves. Select a place for a calculation at its coordinates. These estimates can differ from each other
        and from local mosque timetables.
      </p>
      <p>
        The atlas covers {worldCount.toLocaleString('en-US')} cities, towns and districts across{' '}
        {countryCount} countries and territories.
        {atlas.length !== worldCount &&
          ' Available on this device now · ' + atlas.length.toLocaleString('en-US') + ' places.'}{' '}
        For anywhere else, choose Use coordinates in Search and confirm the time zone.
      </p>
      <p>
        Sunlight follows the clock on the timeline. The globe turns slowly until you select a city or follow a
        prayer. Use the sphere button to pause rotation. Clouds, wind trails and ocean ripples are
        illustrative.
      </p>
      <h3>How we calculate times</h3>
      <p>
        Adhan uses the Muslim World League method (18° Fajr, 17° Isha), standard Asr and a twilight angle
        limit for short nights. A dash marks an unavailable time. The globe does not monitor mosque
        broadcasts.
      </p>
      <p>
        Choose two cities on the globe or use search to see the great-circle distance and the second city’s
        clock relative to the first. Each column uses its own local date. A +1 marks the following day.
      </p>
      <h3>Credits</h3>
      <p>
        City data adapted from <a href="https://www.geonames.org/">GeoNames</a>. Day, night and cloud textures
        by <a href="https://www.solarsystemscope.com/textures/">Solar System Scope</a>, with custom lighting
        and color. Both under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Boundaries
        from Natural Earth via World Atlas.
      </p>
    </div>
  )
}
