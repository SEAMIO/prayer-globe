import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { area, cities, cityName, searchCities } from './cities'
import { countryCount, loadWorld, worldCount } from './world'

afterEach(() => vi.unstubAllGlobals())

async function fromDisk(url: string) {
  const file = await readFile('public/' + url)
  const hash = createHash('sha256').update(file).digest('hex').slice(0, 12)
  expect(url).toBe(`./data/world-${hash}.bin`)
  return new Response(file)
}

describe('on-demand world atlas', () => {
  it('retries a failed download and then shares a single complete population-ordered atlas', async () => {
    const download = vi
      .fn(fromDisk)
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response('corrupt'))
    vi.stubGlobal('fetch', download)
    await expect(loadWorld()).rejects.toThrow('download')
    await expect(loadWorld()).rejects.toThrow()
    const [all, repeated] = await Promise.all([loadWorld(), loadWorld()])
    expect(repeated).toBe(all)
    expect(download).toHaveBeenCalledTimes(3)

    const file = await readFile('public/' + download.mock.calls[2][0])
    const raw = gunzipSync(file)
    const records = 4 + raw.readUInt32LE(0)
    const header = JSON.parse(raw.toString('utf8', 4, records))
    const names = raw.toString('utf8', records + worldCount * 14).split('\n')
    expect(names).toHaveLength(worldCount)
    expect(Object.keys(header.countries)).toHaveLength(countryCount)
    const zones = new Set<string>(header.groups.map((group: string[]) => group[1]))
    expect(zones.size).toBe(394)
    const supported = new Set<string>()
    for (const timeZone of zones) {
      try {
        new Intl.DateTimeFormat('en', { timeZone })
        supported.add(timeZone)
      } catch {
        /* Some supported Node versions predate America/Coyhaique. */
      }
    }
    if (supported.size === zones.size) expect(all).toHaveLength(worldCount)
    expect(all.length).toBeGreaterThan(238_000)
    expect(new Set(all.map((c) => c.code)).size).toBe(countryCount)
    expect(all.slice(0, 3).map((c) => c.name)).toEqual(['Shanghai', 'Chongqing', 'Chengdu'])
    const byId = new Map(all.map((c) => [c.id, c]))
    expect(byId.size).toBe(all.length)
    expect(cities.every((city) => byId.get(city.id) === city)).toBe(true)
    expect(
      all.every(
        (c) =>
          c.name &&
          c.country &&
          c.zone &&
          /^[A-Z]{2}$/.test(c.code) &&
          Math.abs(c.lat) <= 90 &&
          Math.abs(c.lng) <= 180,
      ),
    ).toBe(true)
    expect(cities.filter((c) => /[a-zA-Z]/.test(area(c, true)))).toEqual([])
    expect(all.filter((c) => c.code === 'AE').every((c) => /[ا-ي]/.test(cityName(c, true)))).toBe(true)
    expect(cityName(byId.get('8541977')!, true)).toBe('مركز دبي المالي العالمي')
    const additional = byId.get('4298960')!
    expect(cityName(additional, true)).toBe('لندن')
    expect(area(additional, true)).toContain('الولايات المتحدة')
    expect(searchCities('لندن الولايات المتحدة', all)).toContain(additional)
    expect(cityName(byId.get('2520870')!, true)).toBe('Bollullos de la Mitación')
    expect(area(byId.get('292223')!, true)).toContain('الإمارات')
    expect(byId.get('4250542')).toMatchObject({ name: 'Springfield', region: 'Illinois', code: 'US' })
    expect(byId.get('4409896')).toMatchObject({ name: 'Springfield', region: 'Missouri', code: 'US' })
    expect(byId.get('2520870')?.name).toBe('Bollullos de la Mitación')
    expect(['1121381', '876130', '6949382'].some((id) => byId.has(id))).toBe(false)
    expect(new Set(all.map((c) => [c.code, c.name, c.region].join('|'))).size).toBe(all.length)
  }, 15000)

  it('uses an IANA alias when available and omits unsupported time zones', async () => {
    vi.resetModules()
    const native = Intl.DateTimeFormat
    class LegacyFormat extends native {
      constructor(locale?: string, options?: Intl.DateTimeFormatOptions) {
        if (options?.timeZone === 'Europe/Kyiv' || options?.timeZone === 'America/Coyhaique')
          throw new RangeError()
        super(locale, options)
      }
    }
    vi.stubGlobal('Intl', Object.assign(Object.create(Intl), { DateTimeFormat: LegacyFormat }))
    vi.stubGlobal('fetch', fromDisk)
    const { loadWorld } = await import('./world')
    const all = await loadWorld()
    expect(all.find((c) => c.id === '703448')?.zone).toBe('Europe/Kiev')
    expect(all.some((c) => c.id === '3894426')).toBe(false)
  }, 15000)
})
