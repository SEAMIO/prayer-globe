import { describe, expect, it } from 'vitest'
import { cities, searchCities } from './cities'
import { rows } from './atlas'

describe('city atlas', () => {
  it('keeps unique locations with civil time and valid coordinates', () => {
    const ids = new Set(rows.map(([id]) => id))
    expect(ids.size).toBe(rows.length)
    expect(cities.length).toBeGreaterThan(2500)
    expect(new Set(cities.map((city) => city.code)).size).toBeGreaterThan(230)
    expect(
      cities.every(
        ({ name, country, code, lat, lng, zone }) =>
          name &&
          country &&
          /^[A-Z]{2}$/.test(code) &&
          zone.includes('/') &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180,
      ),
    ).toBe(true)
  })

  it.each([
    ['Mecca', 'Makkah'],
    ['مَكَّة الْمُكَرَّمَة', 'Makkah'],
    ['Medina', 'Madinah'],
    ['المدينة المنورة', 'Madinah'],
    ['Abudhabi', 'Abu Dhabi'],
    ['دبي', 'Dubai'],
    ['SHARJAH, UAE', 'Sharjah'],
    ['nyc', 'New York'],
    ['U.S.A.', 'New York'],
    ['Kuala Lump', 'Kuala Lumpur'],
    ['Sao Paulo', 'São Paulo'],
    ['tromso', 'Tromsø'],
    ['İstanbul', 'Istanbul'],
    ['Marrakech', 'Marrakesh'],
    ['D.C.', 'Washington, DC'],
    ['Kiev', 'Kyiv'],
  ])('matches %s', (query, name) => {
    expect(searchCities(query)[0]?.name).toBe(name)
  })

  it('disambiguates cities by country', () => {
    expect(searchCities('London')[0]?.code).toBe('GB')
    expect(searchCities('London, Canada')[0]?.code).toBe('CA')
    expect(searchCities('London UAE')).toEqual([])
  })

  it('offers popular places for an empty field and reports misses', () => {
    expect(searchCities('  ')[0]?.name).toBe('Makkah')
    expect(searchCities('xyzzy')).toEqual([])
    expect(searchCities('???')).toEqual([])
  })
})
