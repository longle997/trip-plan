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
    const { getDayJourney } = await server.ssrLoadModule('/src/service.js')
    const body = await getDayJourney(['Asakusa, Tokyo', 'Shibuya', 'Harajuku', 'Asakusa, Tokyo'])
    assert.equal(body.km, 18.4)
    assert.equal(calls[0].url, '/api/journey?stop=Asakusa%2C%20Tokyo&stop=Shibuya&stop=Harajuku&stop=Asakusa%2C%20Tokyo')
    assert.doesNotMatch(calls[0].url, /google|mapbox|leaflet|openstreetmap/i)
    assert.equal(await getDayJourney(['Shibuya']), null)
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
