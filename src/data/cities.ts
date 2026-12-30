/// <reference lib="es2021.intl" />
import starterNames from './arabic-starter.txt?raw'
import { countries, rows } from './atlas'

export interface City {
  id: string
  name: string
  country: string
  region?: string
  code: string
  lat: number
  lng: number
  zone: string
}

// An older browser may lack a recently created time zone. Never substitute
// the visitor's zone or a fixed offset for the city's civil time.
function supportsZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

const zones = new Set([...new Set(rows.map((row) => row[5]))].filter(supportsZone))
export const cities: City[] = rows
  .filter((row) => zones.has(row[5]))
  .map(([id, name, code, lat, lng, zone]) => ({ id, name, country: countries[code], code, lat, lng, zone }))

// Prefer these suggestions, then retain the atlas's population order.
const featured = [
  '104515',
  '109223',
  '292223',
  '360630',
  '745044',
  '1642911',
  '2643743',
  '5128581',
  '1735161',
  '1174872',
  '108410',
  '292968',
  '1185241',
  '281184',
  '2553604',
  '2332459',
  '1850147',
  '2147714',
]
const order = new Map(featured.map((id, index) => [id, index]))
const aliases: Record<string, string[]> = {
  '104515': ['Mecca', 'Makka', 'Makkah al Mukarramah', 'مكة', 'مكة المكرمة'],
  '109223': [
    'Medina',
    'Madina',
    'Al Madinah',
    'Madinah al Munawwarah',
    'المدينة',
    'المدينة المنورة',
    'مدينة',
  ],
  '105343': ['Jiddah', 'جدة'],
  '108410': ['Riyad', 'الرياض'],
  '110336': ['الدمام'],
  '107968': ['الطائف'],
  '109323': ['Al Khobar', 'الخبر'],
  '109435': ['Al Jubayl', 'الجبيل'],
  '292223': ['دبي', 'DXB'],
  '292968': ['أبو ظبي', 'AUH'],
  '292913': ['Al Ain City', 'العين'],
  '292672': ['الشارقة'],
  '292932': ['عجمان'],
  '291074': ['رأس الخيمة', 'RAK'],
  '292878': ['الفجيرة'],
  '290594': ['Umm Al Quwain City', 'أم القيوين'],
  '291696': ['Khawr Fakkan', 'خور فكان'],
  '292688': ['Ar Ruways', 'الرويس'],
  '292953': ['Adh Dhayd', 'الذيد'],
  '290030': ['الدوحة'],
  '289888': ['Ar Rayyan', 'الريان'],
  '289962': ['Al Khawr', 'الخور'],
  '287286': ['مسقط'],
  '290340': ['المنامة'],
  '285787': ['مدينة الكويت', 'الكويت'],
  '281184': ['Al Quds', 'القدس', 'ירושלים'],
  '281133': ['غزة'],
  '281124': ['Khan Yunis', 'Khan Younis', 'خان يونس'],
  '282239': ['رام الله'],
  '250441': ['عمان'],
  '276781': ['بيروت'],
  '170654': ['دمشق'],
  '71137': ['صنعاء'],
  '98182': ['بغداد'],
  '99532': ['Basra', 'البصرة'],
  '94824': ['كربلاء'],
  '98860': ['النجف'],
  '112931': ['طهران', 'تهران'],
  '360630': ['Al Qahira', 'القاهرة'],
  '361058': ['الإسكندرية'],
  '360995': ['الجيزة'],
  '379252': ['الخرطوم'],
  '2464470': ['تونس'],
  '2507480': ['الجزائر'],
  '2553604': ['الدار البيضاء'],
  '2542997': ['Marrakech', 'مراكش'],
  '2548885': ['Fez', 'فاس'],
  '2538475': ['الرباط'],
  '57289': ['Hargeisa'],
  '745044': ['اسطنبول', 'إسطنبول'],
  '1174872': ['کراچی'],
  '1172451': ['لاہور'],
  '1176615': ['اسلام آباد'],
  '1185241': ['Dacca', 'ঢাকা'],
  '1205733': ['Chittagong'],
  '1277333': ['Bangalore'],
  '1275339': ['Bombay', 'मुंबई'],
  '1264527': ['Madras'],
  '1275004': ['Calcutta'],
  '1273874': ['Cochin'],
  '1265873': ['Calicut'],
  '1735161': ['KL'],
  '1735106': ['Penang'],
  '1645528': ['Bali'],
  '1566083': ['Saigon'],
  '1816670': ['Peking', '北京'],
  '1850147': ['東京'],
  '2028462': ['Ulaanbaatar'],
  '6611854': ['Naypyidaw'],
  '703448': ['Kiev', 'Київ'],
  '524901': ['Москва'],
  '2867714': ['München'],
  '2886242': ['Cologne'],
  '2761369': ['Wien'],
  '2510911': ['Seville'],
  '2643743': ['London England', 'لندن'],
  '5128581': ['New York City', 'NYC', 'NY'],
  '5368361': ['LA'],
  '5391959': ['SF'],
  '4140963': ['DC'],
}

const countryAliases: Record<string, string[]> = {
  AE: ['UAE', 'Emirates', 'الإمارات', 'الإمارات العربية المتحدة'],
  SA: ['KSA', 'السعودية', 'المملكة العربية السعودية'],
  EG: ['مصر'],
  GB: ['UK', 'Britain', 'Great Britain', 'بريطانيا', 'إنجلترا'],
  US: ['USA', 'America', 'United States of America', 'أمريكا', 'الولايات المتحدة الأمريكية'],
  TR: ['Türkiye'],
  OM: ['سلطنة عمان'],
  PS: ['Palestine', 'فلسطين'],
  KR: ['Korea'],
  NL: ['Netherlands', 'Holland'],
}

// Fold accents, punctuation and common Arabic/Persian spelling variants.
// Preserve non-Latin letters so queries in other scripts remain searchable.
function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\p{M}ـ.'’‘]/gu, '')
    .replace(/[ىی]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ة/g, 'ه')
    .replace(/ı/g, 'i')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

const aliasKeys = new Map(Object.entries(aliases).map(([id, names]) => [id, names.map(normalize)]))
const arabicNames = new Map<string, string>()
const repeatedArabicNames = new Set<string>()
const arabicRegions = new Map<string, string>()
const arabicCountries = new Map<string, string>([
  ['HK', 'هونغ كونغ'],
  ['MO', 'ماكاو'],
  ['XK', 'كوسوفو'],
  ['PS', 'فلسطين'],
])
const countryLabels =
  typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames('ar', { type: 'region', fallback: 'none' })
    : undefined

// Preserve GeoNames IDs and canonical names so changing language never
// changes a selection, calculation, itinerary or marker's identity.
export function addArabicNames(data: string) {
  const seen = new Set(arabicNames.values())
  for (const line of data.trim().split('\n')) {
    const [key, label] = line.split('\t')
    if (key.includes(':')) {
      arabicRegions.set(key, label)
    } else {
      if (seen.has(label)) repeatedArabicNames.add(label)
      seen.add(label)
      arabicNames.set(key, label)
      const variants = aliasKeys.get(key) ?? []
      const normalized = normalize(label)
      if (!variants.includes(normalized)) variants.push(normalized)
      aliasKeys.set(key, variants)
    }
  }
}
addArabicNames(starterNames)

export function cityName(city: City, ar: boolean) {
  if (!ar) return city.name
  if (!city.code) {
    if (city.name === 'Map pin') return 'موقع على الخريطة'
    if (city.name === 'Map pin 2') return 'موقع على الخريطة 2'
  }
  return arabicNames.get(city.id) ?? city.name
}

export function countryName(city: City, ar: boolean) {
  if (!ar) return city.country
  if (!city.code)
    return city.country
      .replace('°N', '° شمالًا')
      .replace('°S', '° جنوبًا')
      .replace('°E', '° شرقًا')
      .replace('°W', '° غربًا')
  let label = arabicCountries.get(city.code)
  if (!label) {
    label = countryLabels?.of(city.code) ?? city.country
    arabicCountries.set(city.code, label)
  }
  return label
}

const indices = new WeakMap<City[], ReturnType<typeof createIndex>>()

function createIndex(list: City[]) {
  const first: City[] = []
  const rest: City[] = []
  for (const city of list) {
    const rank = order.get(city.id)
    if (rank === undefined) rest.push(city)
    else first[rank] = city
  }
  const suggestions = [...first.filter(Boolean), ...rest]
  const names = new Array<string>(suggestions.length)
  const regions = new Map<string, string>()
  const nations = new Map<string, string[]>()
  for (const c of suggestions) {
    if (c.region) {
      const key = c.code + ':' + c.region
      if (!regions.has(key))
        regions.set(key, ' ' + normalize(c.region + ' ' + (arabicRegions.get(key) ?? '')))
    }
    if (!nations.has(c.code))
      nations.set(
        c.code,
        [c.country, countryName(c, true), c.code, ...(countryAliases[c.code] ?? [])].map(normalize),
      )
  }
  return { suggestions, names, nations, regions }
}

function indexFor(list: City[]) {
  let index = indices.get(list)
  if (!index) {
    index = createIndex(list)
    indices.set(list, index)
  }
  return index
}

// Warm the index over several frames. An early query can still fill any gaps.
export function prepareSearch(list: City[]) {
  const { names, suggestions } = indexFor(list)
  let cursor = 0
  function batch() {
    const end = Math.min(cursor + 4000, names.length)
    for (; cursor < end; cursor++) names[cursor] ??= normalize(suggestions[cursor].name)
    if (cursor < names.length) setTimeout(batch, 10)
  }
  batch()
}

export function searchCities(query: string, list: City[] = cities): City[] {
  const text = normalize(query)
  const { suggestions, names, nations, regions } = indexFor(list)
  if (!text) return query.trim() ? [] : suggestions
  const compact = text.replace(/ /g, '')
  const terms = text.split(' ').map((term) => ' ' + term)
  const countries = new Set<string>()
  const suffixes = new Map<string, string>()
  for (const [code, parts] of nations) {
    if (parts.includes(text)) countries.add(code)
    suffixes.set(code, ' ' + parts.join(' '))
  }
  const ranked: City[][] = [[], [], [], [], []]
  for (let i = 0; i < suggestions.length; i++) {
    const c = suggestions[i]
    const name = (names[i] ??= normalize(c.name))
    const alternatives = aliasKeys.get(c.id)
    const key = name.includes(' ') ? name.replace(/ /g, '') : name
    if (key === compact || alternatives?.some((a) => a.replace(/ /g, '') === compact)) ranked[0].push(c)
    else if (countries.has(c.code)) ranked[1].push(c)
    else if (key.startsWith(compact) || alternatives?.some((a) => a.replace(/ /g, '').startsWith(compact)))
      ranked[2].push(c)
    else if (terms.length === 1) {
      if (name.includes(terms[0]) || alternatives?.some((a) => a.includes(terms[0]))) ranked[3].push(c)
      else if (text.length >= 3 && (name.includes(text) || alternatives?.some((a) => a.includes(text))))
        ranked[4].push(c)
    } else {
      const label = ' ' + name + (alternatives ? ' ' + alternatives.join(' ') : '')
      if (!terms.some((term) => label.includes(term))) continue
      const full = label + suffixes.get(c.code) + (c.region ? regions.get(c.code + ':' + c.region) : '')
      if (terms.every((term) => full.includes(term))) ranked[3].push(c)
    }
  }
  return ranked.flat()
}

export function area(city: City, ar = false) {
  if (ar) {
    const country = countryName(city, true)
    if (!city.region || city.name === city.region) return country
    const region = arabicRegions.get(city.code + ':' + city.region)
    // A translated place with no local region can use its country alone.
    // Retain source qualifiers for namesakes and unlocalized towns.
    const translated = arabicNames.get(city.id)
    if (!region && translated && !repeatedArabicNames.has(translated)) return country
    if (region && (region === translated || region === country)) return country
    return (region ?? city.region) + '، ' + country
  }
  return city.region && city.name !== city.region ? city.region + ', ' + city.country : city.country
}
