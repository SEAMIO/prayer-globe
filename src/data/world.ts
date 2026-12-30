import { addArabicNames, cities, type City } from './cities'

// These values identify one release of the on-demand atlas. See build_world.py.
export const worldCount = 238_105
export const countryCount = 246
const atlasUrl = './data/world-37004803be34.bin'
const recordBytes = 14

interface Header {
  countries: Record<string, string>
  groups: [code: string, zone: string, region: string][]
  aliases: Record<string, string[]>
}

function resolveZone(requested: string, aliases: string[]) {
  // Prefer the former name of Kyiv over links for other Ukrainian cities.
  const candidates =
    requested === 'Europe/Kyiv' ? [requested, 'Europe/Kiev', ...aliases] : [requested, ...aliases]
  for (const timeZone of candidates) {
    try {
      new Intl.DateTimeFormat('en', { timeZone })
      return timeZone
    } catch {
      // The browser may predate an IANA rename. Only try IANA links.
    }
  }
  return undefined
}

async function fetchWorld(): Promise<City[]> {
  const response = await fetch(atlasUrl)
  if (!response.ok || !response.body) throw new Error('Unable to download the city atlas')
  // Load extra labels alongside the binary atlas, once. An unavailable
  // translation file must leave the atlas and starter translations usable.
  const labels = import('./arabic-world.txt?raw').catch(() => undefined)
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = await new Response(stream).arrayBuffer()
  const data = new DataView(bytes)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const length = data.getUint32(0, true)
  const header: Header = JSON.parse(decoder.decode(new Uint8Array(bytes, 4, length)))
  const records = length + 4
  const names = decoder.decode(new Uint8Array(bytes, records + worldCount * recordBytes)).split('\n')
  if (names.length !== worldCount || Object.keys(header.countries).length !== countryCount) {
    throw new Error('Incomplete city atlas')
  }

  // Resolve each zone once, then share the region and country strings.
  const zones = new Map<string, string | undefined>()
  const groups = header.groups.map(([code, key, region]) => {
    if (!zones.has(key)) zones.set(key, resolveZone(key, header.aliases[key] ?? []))
    return { code, country: header.countries[code], region: region || undefined, zone: zones.get(key) }
  })
  const starter = new Map(cities.map((city) => [city.id, city]))
  const result: City[] = []
  let start = performance.now()
  for (let i = 0; i < worldCount; i++) {
    // Give input and animation a chance to run on slower devices.
    if (i % 2048 === 0 && performance.now() - start > 10) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      start = performance.now()
    }
    const p = records + i * recordBytes
    const id = String(data.getUint32(p, true))
    const { code, country, region, zone } = groups[data.getUint16(p + 12, true)]
    const existing = starter.get(id)
    if (existing) {
      // Preserve selection, marker and schedule cache identity across both atlases.
      if (region) existing.region = region
      result.push(existing)
    } else if (zone) {
      const lat = data.getInt32(p + 4, true) / 1e5
      const lng = data.getInt32(p + 8, true) / 1e5
      result.push({ id, name: names[i], country, region, code, lat, lng, zone })
    }
  }
  const localized = await labels
  if (localized) addArabicNames(localized.default)
  return result
}

let loading: Promise<City[]> | undefined

/** Returns the population-ordered atlas. Concurrent callers share one fetch and decode. */
export async function loadWorld(): Promise<City[]> {
  loading ??= fetchWorld().catch((error) => {
    loading = undefined
    throw error
  })
  return loading
}
