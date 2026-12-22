import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const chrome = '/usr/bin/google-chrome'

test('place lookup stays off until the user types, and off after a locked pick', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { shouldSearchPlaces } = await server.ssrLoadModule('/src/PlacePicker.jsx')
    assert.equal(shouldSearchPlaces({ query: 'sakura house', touched: false, locked: false }), false)
    assert.equal(shouldSearchPlaces({ query: 's', touched: true, locked: false }), false)
    assert.equal(shouldSearchPlaces({ query: 'sakura house', touched: true, locked: false }), true)
    assert.equal(shouldSearchPlaces({ query: 'SAKURA HOUSE, Shinjuku', touched: true, locked: true }), false)
  } finally {
    await server.close()
  }
})

function testServer() {
  return createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: { ignored: ['**'] } },
    logLevel: 'silent',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('') },
  })
}

async function openSampleTrip(page, origin) {
  await page.goto(origin, { waitUntil: 'load' })
  const sample = page.getByText('Mở chuyến đi mẫu')
  if (await sample.count()) {
    await sample.click()
  } else {
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).first().click()
    await page.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
    await page.getByText('Mở chuyến đi mẫu').click()
  }
  await page.locator('.work-area').waitFor()
}

describe('picker and vehicle switch in the browser', { concurrency: 1 }, () => {
test('picking a Nominatim suggestion closes the list until the user types again', {
  skip: !existsSync(chrome),
  timeout: 60000,
}, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const server = await testServer()
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    const lookups = []
    await page.route('**/places**', async route => {
      const url = new URL(route.request().url())
      lookups.push(url.searchParams.get('q') || '')
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify([
          { name: 'SAKURA HOUSE, Shinjuku, Tokyo', lat: 35.6938, lng: 139.7034, map: 'https://www.google.com/maps/search/?api=1&query=SAKURA%20HOUSE' },
          { name: 'Sakura Hostel, Asakusa', lat: 35.71, lng: 139.79, map: 'https://www.google.com/maps/search/?api=1&query=Sakura%20Hostel' },
        ]),
      })
    })
    await page.route('**/journey**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ km: 28.6 }) }))
    await page.route('**/weather**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hours: [] }) }))
    await openSampleTrip(page, `http://127.0.0.1:${server.httpServer.address().port}/`)
    await page.getByRole('button', { name: 'Sửa hoạt động Đến nơi và nhận phòng' }).first().click()
    const input = page.locator('.place-picker input[name="location"]')
    await input.fill('sakura house')
    await page.locator('.place-picker [role="listbox"]').waitFor()
    const beforePick = lookups.length
    await page.locator('.place-picker [role="option"] button').first().click()
    await page.waitForTimeout(500)
    assert.equal(await page.locator('.place-picker [role="listbox"]').count(), 0)
    assert.equal(lookups.length, beforePick)
    assert.match(await input.inputValue(), /SAKURA HOUSE/)
    await input.fill('sakura house tokyo')
    await page.locator('.place-picker [role="listbox"]').waitFor()
    assert.ok(lookups.length > beforePick)
    await page.close()
  } finally {
    await browser?.close()
    await server.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})

test('sample day 1 km changes across ôtô / xe máy / đi bộ', {
  skip: !existsSync(chrome),
  timeout: 60000,
}, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const server = await testServer()
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
    const kmByProfile = { driving: 28.6, bike: 30.1, foot: 26.8 }
    await page.route('**/journey**', route => {
      const url = new URL(route.request().url())
      const profile = url.searchParams.get('profile') || 'driving'
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ km: kmByProfile[profile] ?? kmByProfile.driving }),
      })
    })
    await page.route('**/weather**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hours: [] }) }))
    await openSampleTrip(page, `http://127.0.0.1:${server.httpServer.address().port}/`)
    await page.waitForSelector('.journey-chip')
    const read = async () => page.locator('.journey-chip').innerText()
    assert.match(await read(), /Tổng 28,6 km/)
    await page.getByRole('radio', { name: 'xe máy' }).click()
    await page.waitForFunction(() => document.querySelector('.journey-chip')?.textContent.includes('30,1'))
    assert.match(await read(), /Tổng 30,1 km/)
    await page.getByRole('radio', { name: 'đi bộ' }).click()
    await page.waitForFunction(() => document.querySelector('.journey-chip')?.textContent.includes('26,8'))
    assert.match(await read(), /Tổng 26,8 km/)
    await page.close()
  } finally {
    await browser?.close()
    await server.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
})
