import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { JOURNEY_CACHE_TTL_MS, activityPlaces, clearHotelPinCache, clearJourneyCache, dayStops, formatKm, hotelLocation, journeyCacheKey, journeyMode, loadDayJourney, peekJourneyKm, resolveHotelPin } from './journey.js'
import { asPin } from './model.js'

if (!globalThis.localStorage) {
  const data = new Map()
  globalThis.localStorage = {
    get length() { return data.size },
    key(index) { return [...data.keys()][index] ?? null },
    getItem(key) { return data.has(key) ? data.get(key) : null },
    setItem(key, value) { data.set(String(key), String(value)) },
    removeItem(key) { data.delete(key) },
    clear() { data.clear() },
  }
}

test('hotel and activity places skip empty locations', () => {
  assert.equal(hotelLocation([{ location: '' }, { location: '  Asakusa, Tokyo  ' }]), 'Asakusa, Tokyo')
  assert.equal(hotelLocation([]), '')
  assert.deepEqual(activityPlaces({
    activities: [
      { location: 'Shibuya' },
      { location: '' },
      { location: '  ' },
      { location: 'Harajuku' },
    ],
  }), ['Shibuya', 'Harajuku'])
})

test('day stops use confirmed pins only and wrap a pinned hotel', () => {
  const hotel = { location: 'Asakusa, Tokyo', lat: 35.7148, lng: 139.7967 }
  const shibuya = asPin(35.6619, 139.7041, 'Shibuya')
  const harajuku = asPin(35.6702, 139.7027, 'Harajuku')
  const shinjuku = asPin(35.6938, 139.7034, 'Shinjuku')
  const pins = dayStops({
    activities: [
      { location: 'Shibuya', lat: 35.6619, lng: 139.7041 },
      { location: '' },
      { location: 'Harajuku', lat: 35.6702, lng: 139.7027 },
      { location: 'Shinjuku', lat: 35.6938, lng: 139.7034 },
      { location: 'Label only' },
    ],
  }, [hotel])
  assert.equal(pins.length, 5)
  assert.equal(pins[0].name, 'Asakusa, Tokyo')
  assert.equal(pins[1].name, shibuya.name)
  assert.equal(pins[2].name, harajuku.name)
  assert.equal(pins[3].name, shinjuku.name)
  assert.equal(pins[4].name, 'Asakusa, Tokyo')
  const hotelOnly = dayStops({ activities: [{ location: 'Shibuya' }] }, [hotel])
  assert.equal(hotelOnly.length, 2)
  assert.equal(hotelOnly[0].name, 'Asakusa, Tokyo')
  assert.equal(hotelOnly[1].name, 'Asakusa, Tokyo')
  assert.equal(dayStops({ activities: [{ location: 'Shibuya', lat: 35.66, lng: 139.70 }] }, []).length, 1)
})

test('resolveHotelPin prefers stored lat/lng and geocodes a label-only hotel once', async () => {
  clearHotelPinCache()
  let calls = 0
  const search = async (query, city, options) => {
    calls += 1
    assert.equal(options.provider, 'nominatim')
    assert.match(query, /Vạn Hạnh/)
    assert.equal(city, 'Đà Lạt')
    return { suggestions: [{ lat: 11.943, lng: 108.441, name: "Kem's House" }] }
  }
  const pinned = await resolveHotelPin([{ location: "Kem's House", lat: 11.941, lng: 108.438 }], 'Đà Lạt', search)
  assert.equal(pinned.lat, 11.941)
  assert.equal(pinned.lng, 108.438)
  assert.equal(calls, 0)
  const labelOnly = [{ name: "Kem's House", location: '43/12 Vạn Hạnh, Lâm Viên - Đà Lạt, Lâm Đồng 670000' }]
  const geocoded = await resolveHotelPin(labelOnly, 'Đà Lạt', search)
  assert.equal(geocoded.lat, 11.943)
  assert.equal(geocoded.lng, 108.441)
  assert.equal(geocoded.name, "Kem's House")
  assert.equal(calls, 1)
  assert.equal((await resolveHotelPin(labelOnly, 'Đà Lạt', search)).lat, 11.943)
  assert.equal(calls, 1)
  const pins = dayStops({ activities: [{ location: 'Thác Datanla', lat: 11.90, lng: 108.45 }] }, labelOnly, geocoded)
  assert.equal(pins[0].lat, 11.943)
  assert.equal(pins[1].lat, 11.90)
  assert.equal(pins[2].lat, 11.943)
})

test('Vietnamese km labels hide empty and use a comma decimal', () => {
  assert.equal(formatKm(18), '18 km')
  assert.equal(formatKm(12.5), '12,5 km')
  assert.equal(formatKm(12.54), '12,5 km')
  assert.equal(formatKm(0), '')
  assert.equal(formatKm(null), '')
  assert.equal(formatKm(undefined), '')
})

test('journey mode maps Vietnamese vehicle labels to OSRM profiles', () => {
  assert.equal(journeyMode('driving'), 'driving')
  assert.equal(journeyMode('bike'), 'bike')
  assert.equal(journeyMode('foot'), 'foot')
  assert.equal(journeyMode('transit'), 'driving')
  assert.equal(journeyMode(''), 'driving')
})

test('loadDayJourney hides missing or unmeasurable totals', async () => {
  clearJourneyCache()
  const a = asPin(35.66, 139.70, 'A')
  const b = asPin(35.67, 139.70, 'B')
  const c = asPin(35.68, 139.70, 'C')
  const d = asPin(35.69, 139.70, 'D')
  const e = asPin(35.70, 139.70, 'E')
  const f = asPin(35.71, 139.70, 'F')
  assert.equal(await loadDayJourney(async () => ({ km: 18.4 }), [a, b]), 18.4)
  assert.equal(await loadDayJourney(async () => ({ km: null }), [c, d]), null)
  assert.equal(await loadDayJourney(async () => { throw new Error('nope') }, [e, f]), null)
  assert.equal(await loadDayJourney(async () => ({ km: 18 }), [a]), null)
  const profiles = []
  const kmFor = async (_pins, profile) => {
    profiles.push(profile)
    return { km: { driving: 28.6, bike: 28.8, foot: 26.8 }[profile] }
  }
  clearJourneyCache()
  const meta = { tripId: 'tokyo', dayId: 'day-1' }
  assert.equal(await loadDayJourney(kmFor, [a, b], 'driving', meta), 28.6)
  assert.equal(await loadDayJourney(kmFor, [a, b], 'bike', meta), 28.8)
  assert.equal(await loadDayJourney(kmFor, [a, b], 'foot', meta), 26.8)
  assert.equal(await loadDayJourney(kmFor, [a, b], 'driving', meta), 28.6)
  assert.deepEqual(profiles, ['driving', 'bike', 'foot'])
  assert.equal(peekJourneyKm([a, b], 'bike', meta), 28.8)
  const inflight = []
  let release
  const gate = new Promise(resolve => { release = resolve })
  const slow = async (_pins, profile) => {
    inflight.push(profile)
    await gate
    return { km: 9 }
  }
  const first = loadDayJourney(slow, [c, d], 'bike')
  const second = loadDayJourney(slow, [c, d], 'bike')
  release()
  assert.deepEqual(await Promise.all([first, second]), [9, 9])
  assert.deepEqual(inflight, ['bike'])
})

test('journey km cache lasts 24h per trip day pin hash and mode', async () => {
  clearJourneyCache()
  const a = asPin(35.66, 139.70, 'A')
  const b = asPin(35.67, 139.70, 'B')
  const meta = { tripId: 'tokyo', dayId: 'day-1' }
  let calls = 0
  const get = async (_pins, profile) => {
    calls += 1
    return { km: profile === 'bike' ? 30.1 : 28.6 }
  }
  assert.equal(await loadDayJourney(get, [a, b], 'driving', meta), 28.6)
  assert.equal(await loadDayJourney(get, [a, b], 'driving', meta), 28.6)
  assert.equal(await loadDayJourney(get, [a, b], 'bike', meta), 30.1)
  assert.equal(calls, 2)
  assert.equal(peekJourneyKm([a, b], 'driving', meta), 28.6)
  const key = `tripplan:journey:${journeyCacheKey({ ...meta, pins: [a, b], profile: 'driving' })}`
  const stale = { km: 28.6, storedAt: Date.now() - JOURNEY_CACHE_TTL_MS - 10 }
  localStorage.setItem(key, JSON.stringify(stale))
  clearJourneyCache()
  localStorage.setItem(key, JSON.stringify(stale))
  assert.equal(peekJourneyKm([a, b], 'driving', meta), null)
  assert.equal(await loadDayJourney(get, [a, b], 'driving', meta), 28.6)
  assert.equal(calls, 3)
})

test('journey chip matches Figma copy and stays off empty days', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { JourneyChip, DayGroup, DayRouteTools } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const chip = renderToStaticMarkup(React.createElement(JourneyChip, { dayIndex: 0, km: 18 }))
    assert.match(chip, /Tổng 18 km/)
    assert.doesNotMatch(chip, /Tổng quãng đường · Ngày/)
    assert.match(chip, /class="journey-chip"/)
    assert.equal(renderToStaticMarkup(React.createElement(JourneyChip, { dayIndex: 0, km: null })), '')
    const row = renderToStaticMarkup(React.createElement(DayRouteTools, {
      chips: [
        { key: 'out', label: 'Lộ trình đi', href: 'https://www.google.com/maps/dir/?api=1&origin=35.71,139.79&destination=35.66,139.70&travelmode=driving' },
        { key: 'back', label: 'Lộ trình về', href: 'https://www.google.com/maps/dir/?api=1&origin=35.66,139.70&destination=35.71,139.79&travelmode=driving' },
      ],
      dayIndex: 0,
      km: 28.6,
      onModeChange() {},
    }))
    assert.match(row, /day-route-tools/)
    assert.match(row, /Lộ trình đi/)
    assert.match(row, /Lộ trình về/)
    assert.match(row, /Tổng 28,6 km/)
    assert.doesNotMatch(row, /journey-mode/)
    assert.doesNotMatch(row, /aria-label="ôtô"/)
    assert.match(row, /day-route-meter/)
    assert.match(row, /origin=35\.71,139\.79/)
    assert.match(row, /travelmode=driving/)
    const group = renderToStaticMarkup(React.createElement('table', null,
      React.createElement(DayGroup, {
        day: { date: '2026-07-18' },
        index: 0,
        allDays: true,
        columnCount: 5,
        journeyKm: 12.5,
        routeChips: [
          { key: 'out', label: 'Lộ trình đi', href: 'https://www.google.com/maps/dir/?api=1&origin=35.71,139.79&destination=35.66,139.70&travelmode=driving' },
          { key: 'back', label: 'Lộ trình về', href: 'https://www.google.com/maps/dir/?api=1&origin=35.66,139.70&destination=35.71,139.79&travelmode=driving' },
        ],
      },
        React.createElement('tr', null, React.createElement('td', null, 'Activity')))))
    assert.match(group, /journey-day-row/)
    assert.match(group, /day-route-tools/)
    assert.match(group, /Tổng 12,5 km/)
    const empty = renderToStaticMarkup(React.createElement('table', null,
      React.createElement(DayGroup, { day: { date: '2026-07-18' }, index: 1, allDays: true, columnCount: 5 },
        React.createElement('tr', null, React.createElement('td', null, 'Empty')))))
    assert.doesNotMatch(empty, /journey-chip/)
    assert.doesNotMatch(empty, /Lộ trình đi/)
  } finally { await server.close() }
})
