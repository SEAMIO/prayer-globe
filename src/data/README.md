# City atlases

Prayer Globe adapts the [GeoNames gazetteer](https://www.geonames.org/export/),
licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
Keep the GeoNames credit, license link and description of changes with copies of the data.
GeoNames supplies these [exports](https://download.geonames.org/export/dump/readme.txt)
without a guarantee of accuracy, currency or completeness.

## Coverage on 29 December 2026

| Atlas                                            |  Places | Country and territory codes | IANA time zone names |
| ------------------------------------------------ | ------: | --------------------------: | -------------------: |
| Initial view, `atlas.ts`                         |   2,728 |                         244 |                  356 |
| Full atlas, `public/data/world-37004803be34.bin` | 238,105 |                         246 |                  394 |

Both atlases use GeoNames IDs, point coordinates and civil time zones. Country names
and codes follow the source, including XK for Kosovo. Coordinates are points within
places. Distances and prayer times are estimates for those points. Neither dataset
covers every village or neighborhood.

The initial selection comes from `cities15000.zip`. It includes national capitals,
up to five of the largest places in each country, a representative of each available
time zone, and cities with at least 350,000 residents. Lower regional thresholds and
handpicked smaller places improve coverage around the Gulf, across Africa and Asia,
and elsewhere. See `refresh.py` for the complete selection. It keeps the largest
qualifying namesake within a country.

The full atlas starts with all 238,176 records in `cities500.zip`, including towns,
districts and administrative seats. The name of the export does not imply a strict
population cutoff. We exclude 40 abandoned (`PPLQ`), 22 historical (`PPLH`) and
9 destroyed (`PPLW`) places according to the [GeoNames feature codes](https://www.geonames.org/export/codes.html).
The one former capital (`PPLCH`) has a positive recorded population and remains in
the atlas. The generator sorts by descending population, then by ID as text. It
omits population figures and unused fields, joins country and region names and
applies the same display name changes as the initial selection.

The full atlas preserves namesakes. First-level regions distinguish most places.
Where necessary we append a district or county and finally coordinates. There are
518 places without a region label. The client reuses the exact initial city objects
by ID, adding their region on load so that existing selections stay intact.

## Arabic names

The 30 December 2026 Arabic overlay covers all 2,728 starter locations, including
every cinematic stop, and another 21,284 atlas locations. It covers all 107 places
in the United Arab Emirates. GeoNames provides most names. We selected current
Arabic alternate names, removed formatting controls, normalized spelling and added
editorial transliterations and corrections in `arabic-edits.txt` and
`arabic-regions.txt`. Transliterations may differ from local usage.

The generated files use a key and a label separated by a tab. `arabic-starter.txt`
is bundled with the app. `arabic-world.txt` loads alongside the atlas and includes
2,367 regional labels. A numeric key identifies a GeoNames place. Region keys
use the country code and original region label. The browser supplies Arabic country
names through `Intl.DisplayNames`, with a few shortened display names.
Places without translations keep their source names. The original qualifier also
remains available for namesakes when a region lacks a translation. Both languages
search the same names, aliases and locations.

To regenerate the overlays after refreshing the atlas, use the same exports directory
as below and add the [GeoNames alternate names export](https://download.geonames.org/export/dump/alternateNamesV2.zip).
Its SHA-256 on 30 December 2026 was
`c55603d3a75f77e08e6da22f58de1ff40af573f4fcfd9f80fcf544cc38173ad7`.

```sh
curl -fsSL "$base/alternateNamesV2.zip" -o "$exports_dir/alternateNamesV2.zip"
python3 -B src/data/build_arabic.py "$exports_dir"
```

## Loading and storage

`loadWorld()` fetches the fingerprinted file relative to the app's base URL, using
the browser's gzip `DecompressionStream`. Serve the file unchanged as binary data.
Its internal gzip layer is part of the file format. Concurrent requests reuse the
same load and a failed fetch can be retried. All place data comes from the app's
own static files. The browser does not contact GeoNames or IANA.

The decompressed file starts with a four-byte little-endian unsigned length and
that many bytes of UTF-8 JSON for countries, groups and zone aliases. Each place
then occupies 14 bytes in little-endian order.

| Field                                          | Type                                                          |
| ---------------------------------------------- | ------------------------------------------------------------- |
| GeoNames ID                                    | unsigned 32-bit integer                                       |
| Latitude, longitude                            | two signed 32-bit integers in hundred-thousandths of a degree |
| Index into the country, zone and region groups | unsigned 16-bit integer                                       |

The final section stores one UTF-8 name per line in the same order. The filename
contains the first 12 hex digits of the compressed file's SHA-256 digest.
`worldCount` and `countryCount` refer to the complete file. The initial view
skips unsupported time zone names. The full loader tries named links from the
[public-domain IANA backward file](https://data.iana.org/time-zones/tzdb/backward)
before omitting places the browser's `Intl` cannot resolve. It never substitutes
the visitor's time zone or guesses a fixed offset.

## Refresh

Use Python 3.10 or newer with its standard library. From the repository root, run
the following to fetch a new snapshot and generate both atlases.

```sh
exports_dir="$(mktemp -d)"
base=https://download.geonames.org/export/dump
for file in cities15000.zip cities500.zip countryInfo.txt admin1CodesASCII.txt admin2Codes.txt
do
  curl -fsSL "$base/$file" -o "$exports_dir/$file"
done
curl -fsSL https://data.iana.org/time-zones/tzdb/backward -o "$exports_dir/backward"
python3 src/data/refresh.py "$exports_dir"
python3 src/data/build_world.py "$exports_dir"
```

Update the filename and counts in `world.ts` and this document using the generator
output. Remove the superseded binary. Review changes to featured IDs, aliases,
time zones and place names, update the snapshot checks in `world.test.ts`, then run
`npm test -- src/data`. Keep the inputs to reproduce a specific snapshot. GeoNames
updates its exports daily. A different compression library may produce a different
fingerprint even with the same source files.

| Input                                                                                  | SHA-256 on 29 December 2026                                        |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [cities15000.zip](https://download.geonames.org/export/dump/cities15000.zip)           | `e832100583c2321047f546ffdc76e83e113e83a4206ed490cd904a2082bc7af5` |
| [cities500.zip](https://download.geonames.org/export/dump/cities500.zip)               | `ef5a6ac97c3d1fd261565c5f3364706d7452e0ab9623ced2e7c8e94d9b0ae1aa` |
| [countryInfo.txt](https://download.geonames.org/export/dump/countryInfo.txt)           | `79f8f59ea01cbb40438bf1856dd6c2ff201f03f8fc72d0530b2646aaf603ef04` |
| [admin1CodesASCII.txt](https://download.geonames.org/export/dump/admin1CodesASCII.txt) | `f8f097f17c62ce2d751a235be3cae5ca5d099c5794d8eab3afb0385f08f05813` |
| [admin2Codes.txt](https://download.geonames.org/export/dump/admin2Codes.txt)           | `51d82beb4c376a9f18054441da0892e227e54278289086db8b785d3dd950d01e` |
| [backward](https://data.iana.org/time-zones/tzdb/backward)                             | `b8296b9ef1ece72d813878132c0f17e2c52b26af6004eeb9c37d049b64cd9401` |
