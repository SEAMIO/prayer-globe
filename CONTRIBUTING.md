# Contributing to Prayer Globe

Use the [local setup](README.md#run-locally) to start the app. Keep changes focused and describe what a visitor will see or what a contributor can now do. For visual changes, include desktop and phone screenshots. For time calculations, include a city, calculation method, local date, time zone and a reproducible example.

## Where to start

| File or directory | Responsibility |
| --- | --- |
| `src/pages/Globe.tsx` | Selection, comparison flow, filters and preferences |
| `src/components/globe/` | Camera, input, Earth textures, labels, wave paths and software fallback |
| `src/components/CityPanel.tsx` | Current calls and local timetables |
| `src/components/useTimeline.ts` | Live clock, pause and accelerated playback |
| `src/lib/prayers.ts` | Solar day handling, high latitudes and cached schedules |
| `src/data/` | GeoNames selection, refresh script and search aliases |
| `src/index.css` | Responsive layout and visual styles |
| `tests/` | Playwright tests against the built app |

All time values passed between components are Unix milliseconds unless a function documents another unit. Keep calculations independent of the viewer’s time zone. Preserve missing solar events as unavailable. Include tests when a change could alter dates, offsets or schedules.

The [atlas guide](src/data/README.md) explains how to regenerate the dataset. Edit the generator or alias table for corrections. Include source attribution and redistribution terms for any new data or media.

## Checks before opening a pull request

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

If you already have Google Chrome, `BROWSER_CHANNEL=chrome npm run test:browser` uses that installation. For changes to the renderer, check WebGL and the software fallback. For changes to controls, try tab navigation, Escape and a narrow touch viewport.

Use the committed npm lockfile. Keep the browser experience free of API secrets, tracking scripts and third-party requests. Update [third-party notices](THIRD_PARTY_NOTICES.md) when adding or updating shipped dependencies. Contributions to the application code use the [MIT license](LICENSE).
