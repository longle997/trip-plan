import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('weather is requested from the backend weather route, not a third-party key', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
  })
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(JSON.stringify({ place: 'Shibuya', date: '2026-07-18', hours: [{ hour: '10:00', icon: 'cloud', summary: '26°C · Mưa 20%' }] }), { status: 200 })
    }
    const { getDayWeather } = await server.ssrLoadModule('/src/service.js')
    const body = await getDayWeather('2026-07-18', 'Shibuya', 'Tokyo & Kyoto')
    assert.equal(body.hours[0].hour, '10:00')
    assert.equal(calls[0].url, '/api/weather?date=2026-07-18&location=Shibuya&city=Tokyo%20%26%20Kyoto')
    assert.doesNotMatch(calls[0].url, /accuweather|open-meteo/i)
    assert.equal(await getDayWeather('2026-07-18', ''), null)
    assert.equal((await getDayWeather('2026-07-18', 'Shibuya')).hours[0].hour, '10:00')
    assert.equal(calls[1].url, '/api/weather?date=2026-07-18&location=Shibuya')
  } finally {
    globalThis.fetch = originalFetch
    await server.close()
  }
})

test('journey is requested from the backend journey route, not a map SDK', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
  })
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(JSON.stringify({ km: 18.4 }), { status: 200 })
    }
    const { getDayJourney, searchPlaces, resolvePlace } = await server.ssrLoadModule('/src/service.js')
    const pins = [
      { lat: 35.7148, lng: 139.7967 },
      { lat: 35.6619, lng: 139.7041 },
      { lat: 35.6702, lng: 139.7027 },
      { lat: 35.7148, lng: 139.7967 },
    ]
    const body = await getDayJourney(pins)
    assert.equal(body.km, 18.4)
    assert.equal(calls[0].url, '/api/journey?pin=35.7148%2C139.7967&pin=35.6619%2C139.7041&pin=35.6702%2C139.7027&pin=35.7148%2C139.7967&profile=driving')
    const bike = await getDayJourney(pins, 'bike')
    assert.equal(bike.km, 18.4)
    assert.equal(calls[1].url, '/api/journey?pin=35.7148%2C139.7967&pin=35.6619%2C139.7041&pin=35.6702%2C139.7027&pin=35.7148%2C139.7967&profile=bike')
    assert.doesNotMatch(calls[0].url, /google|mapbox|leaflet|openstreetmap|nominatim/i)
    assert.equal(await getDayJourney([pins[0]]), null)
    await searchPlaces('abc', 'Đà Lạt')
    assert.equal(calls.length, 2)
    await searchPlaces('Thé Villa', 'Đà Lạt')
    assert.equal(calls[2].url, '/api/places?q=Th%C3%A9%20Villa&city=%C4%90%C3%A0%20L%E1%BA%A1t')
    await resolvePlace('auto:the-villa')
    assert.equal(calls[3].url, '/api/places/details?refid=auto%3Athe-villa')
    assert.doesNotMatch(JSON.stringify(calls), /GOOGLE_MAPS|maps\.googleapis|VITE_VIETMAP|VIETMAP_API_KEY/)
  } finally {
    globalThis.fetch = originalFetch
    await server.close()
  }
})

test('integrated upload uses the configured API path for all three requests', async () => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
  })
  const originalFetch = globalThis.fetch
  const originalBitmap = globalThis.createImageBitmap
  const calls = []
  const file = { name: 'photo.png', type: 'image/png', size: 4_500_000 }
  try {
    globalThis.createImageBitmap = async () => ({ close() {} })
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      if (calls.length === 1) return new Response(JSON.stringify({ id: 'asset-1', url: 'https://untrusted.example/upload', headers: { 'X-Trip-Upload-Ticket': 'ticket' } }), { status: 200 })
      if (calls.length === 2) return new Response(null, { status: 200 })
      return new Response(JSON.stringify({ id: 'asset-1' }), { status: 200 })
    }
    const { uploadImage } = await server.ssrLoadModule('/src/service.js')
    await assert.rejects(uploadImage({ ...file, size: 4_500_001 }, { id: 'trip-1' }), /4,5 MB/)
    assert.deepEqual(await uploadImage(file, { id: 'trip-1' }), { id: 'asset-1' })
    assert.deepEqual(calls.map(call => [call.url, call.options.method]), [
      ['/api/trips/trip-1/uploads', 'POST'],
      ['/api/trips/trip-1/uploads/asset-1/data', 'PUT'],
      ['/api/trips/trip-1/uploads/asset-1/complete', 'POST'],
    ])
    assert.equal(calls[1].options.headers['X-Trip-Upload-Ticket'], 'ticket')
    assert.equal(calls[1].options.body, file)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.createImageBitmap = originalBitmap
    await server.close()
  }
})
