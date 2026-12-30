# عالم الأذان · Prayer Globe

<div dir="rtl" lang="ar">

تابع مواقيت الصلوات الخمس حول العالم. اختر صلاة لتتبّع موجتها، أو ابحث عن مدينتين لمقارنة المواقيت والمسافة وفارق التوقيت. في الجولة السينمائية، تظهر كل مدينة مع دخول وقت الصلاة فيها.

تفتح الواجهة بالعربية تلقائيًا. اضغط على زر **EN** للتبديل إلى الإنجليزية، أو على **عربي** للعودة. يُحفظ اختيارك على جهازك.

</div>

Follow the call to prayer as it moves around Earth. Five moving waves of light show where Fajr, Dhuhr, Asr, Maghrib and Isha begin. Their leading edges follow the clock. Ripples roll west and glints travel along each wave, lighting up nearby places in sequence.

**[Open Prayer Globe](https://globe.seamio.dev)**

![Prayer Globe showing the five prayer paths across Africa, Europe and Asia](public/preview.jpg)

## Explore the globe

Arabic is the default. Select **EN** in the header for English or **عربي** to return to Arabic. The app remembers your language on this device. The globe keeps its geographic orientation, and the UTC ruler runs left to right in both languages. Arabic text uses the bundled Noto Sans Arabic variable font.

Search accepts both Arabic and English names. All 2,728 starter locations and the cinematic routes have Arabic labels. Additional locations use Arabic where available and retain their source names elsewhere. Coordinate entry accepts both 25.2048 and ٢٥٫٢٠٤٨.

- The globe turns east at 0.9° per second at the default zoom. Prayer waves move west. The sphere button pauses or resumes rotation. Selecting a city or prayer puts the camera on that location or path. Dragging pauses free rotation for five seconds.
- Drag to rotate. Scroll or pinch to zoom. Select a prayer in the legend to follow its path. Select it again to see all five.
- Press **Play** to follow one UTC day on a loop. At 600×, one day takes 2 minutes and 24 seconds. At 3600× it takes 24 seconds. Each major tick sits directly above its UTC label. Drag or tap the ruler to pause at a time. With the ruler focused, use the arrow keys to step by one minute. The scale runs from midnight to midnight, with 23:59 the last selectable minute. Choose **Go live** to return to the current time.
- Search by name, adding the region or country for namesakes. For places outside the atlas, choose **Use coordinates** in Search. Enter decimal degrees and confirm the time zone suggested from the nearest place, especially near borders.
- Pick a city on the globe or search for one. The local schedule includes sunrise for reference and a countdown to the next prayer.
- Choose **Compare cities** or pick a second city on the globe. The connecting line follows the shortest path over a spherical Earth. The clock difference describes the second city relative to the first. Swap the cities to reverse it.
- In **Settings**, change local clock format, distance units, atmospheric effects and motion. The app respects the device’s reduced motion preference unless you override it in Settings. On small screens, tap the panel handle to expand or collapse it.

Keyboard shortcuts include `/` for city search, the arrow keys and Enter for results, and Escape to go back. With the globe focused, use arrows to rotate, `+` and `-` to zoom and Home to recenter.

## Cinematic mode

Select **Cinematic** to follow a single wave through a sequence of cities. The tour picks up at the next stop on the selected UTC day. It uses the active prayer, or Maghrib when all five are visible. The prayer menu lets you switch waves.

![Cinematic mode lighting up Dubai for Maghrib](docs/cinematic.jpg)

Each stop shows the country, city, local date and calculated prayer time. The route uses a curated set of cities, with stops chosen by prayer time and distance to keep the camera moving west. The tour compresses one UTC day into a loop. It uses its own clock, so it can linger at a city and travel faster across oceans. With motion off, the view cuts between stops.

Use the previous, pause and next controls or the left and right arrow keys. **Exit** or Escape returns to the map. The live clock catches up, and a paused timeline keeps its position.

## Run locally

Use Node.js 22.13 or later on the 22.x line, or Node.js 24 or later, and npm. From the repository root, run the following commands and open the address Vite prints.

```sh
npm ci
npm run dev
```

No API key, account, database, location permission or environment file is required. All data, map imagery and fonts are bundled. The browser computes schedules and searches locally. It stores display preferences in local storage.

## Light and atmosphere

The opening view frames sunset. Sunlight, twilight and city lights follow the UTC timeline, including during accelerated playback. The camera turns independently of the clock. Cloud drift, wind streaks and ocean reflections are illustrative animations. They use bundled imagery and procedural effects without a weather service.

## How to read the times

The five calls are **estimates for each location**. Prayer Globe does not listen to mosque broadcasts or measure attendance. Check your local timetable for observance.

- [Adhan](https://github.com/batoulapps/adhan-js) calculates the schedule with the Muslim World League method, 18° Fajr, 17° Isha and standard Asr. Short nights use the twilight angle rule. A dash means a reliable time was unavailable, including during some polar conditions.
- Each schedule belongs to the local civil date of solar noon. An event can fall on an adjacent date, shown with a small day offset. The browser’s IANA time zone data handles daylight saving transitions. All times depend on the device clock.
- Each wave connects places where the same prayer starts at the same instant. Time zones change the clock labels. The [Sun’s position](https://aa.usno.navy.mil/faq/sun_approx), latitude and date shape the [prayer curves](https://praytimes.org/docs/calculation). Dhuhr follows the solar meridian with the method’s one-minute adjustment. Maghrib follows the evening horizon at −0.833°. Asr depends on shadow length, so a bend near the latitude where the Sun passes overhead is expected. Fajr and Isha follow twilight, subject to the short-night limit.
- For Fajr, Asr and Isha, the renderer interpolates a quarter-degree grid at 135° east and west across three solar dates. The paths are estimates. Differences can exceed one minute around the date line and be larger near the poles, especially for grazing sunsets. The lines fade at gaps instead of connecting unrelated crossings. The glow, ripples and glints are illustrative.
- The global feed estimates calls for each place by interpolating prayer times at quarter-degree latitude intervals and two meridians. The most populous 128 places and those at or beyond 64° latitude use the full solver. The five-minute count includes towns and districts. Nearby lights are grouped on the map. **View all** freezes a snapshot so it stays readable during playback. Selecting any place calculates its timetable directly at its coordinates. Rounding and interpolation can cause differences between the feed and the timetable.
- The bundled [GeoNames atlas](src/data/README.md) expands from 2,728 starter locations to 238,105 cities, towns and districts in 246 countries and territories. The 4.25 MB binary loads in the background and requires browser support for gzip decompression. Unsupported time zones can reduce coverage. The search dialog shows the available count and offers a retry if loading fails. Coverage is broad but incomplete.

## Verify and deploy

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run preview
```

The build runs strict TypeScript checks and writes a static site to `dist/`. Deploy the contents of that directory to any static HTTP host. Keep its license and notice files. Relative asset paths support subdirectories. If preserving a previous `/globe` URL, redirect it to the site root. For link previews on a public host, set the Open Graph image URL in `index.html` to the absolute URL of the hosted `preview.jpg`.

The renderer uses WebGL 2 when available and switches to a lower-resolution Canvas 2D globe if WebGL is unavailable or its context is lost.

## Contributing and licensing

See the [contribution guide](CONTRIBUTING.md) for the project layout, tests and data update process. Please report security issues privately as described in [SECURITY.md](SECURITY.md).

Original application code is available under the [MIT license](LICENSE). City data adapted from [GeoNames](https://www.geonames.org/) and Earth textures by [Solar System Scope](https://www.solarsystemscope.com/textures/) are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The renderer changes lighting and color. Country boundaries come from Natural Earth via World Atlas. See [third-party notices](THIRD_PARTY_NOTICES.md) for full terms and credits, including those for fonts and the preview image.
