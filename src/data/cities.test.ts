import { describe, expect, it } from 'vitest'
import { area, cities, cityName, countryName, searchCities } from './cities'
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

  it('covers the entire starter atlas and preserves English names', () => {
    expect(cities.every((c) => /[ا-ي]/.test(cityName(c, true)) && /[ا-ي]/.test(countryName(c, true)))).toBe(
      true,
    )
    expect(cities.every((c) => cityName(c, false) === c.name && countryName(c, false) === c.country)).toBe(
      true,
    )
    const pin = { ...cities[0], id: 'custom:0,1', code: '', name: 'Map pin', country: '0.000°N · 1.000°E' }
    expect(cityName(pin, true)).toBe('موقع على الخريطة')
    expect(area(pin, true)).toBe('0.000° شمالًا · 1.000° شرقًا')
    expect(cityName({ ...pin, name: 'منزلي' }, true)).toBe('منزلي')
  })

  it.each([
    ['نيو يورك', 'New York'],
    ['البرازيل', 'São Paulo'],
    ['لندن كندا', 'London'],
    ['طوكيو اليابان', 'Tokyo'],
    ['إسْطَنبول', 'Istanbul'],
    ['كوالا لُمبور', 'Kuala Lumpur'],
    ['المدينة المنورة', 'Madinah'],
    ['أبو ظبي', 'Abu Dhabi'],
    ['واشنطن العاصمة', 'Washington, DC'],
  ])('finds Arabic city or country %s', (query, name) => {
    const result = searchCities(query)[0]
    expect(result.name).toBe(name)
    if (query === 'لندن كندا') expect(result.code).toBe('CA')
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
