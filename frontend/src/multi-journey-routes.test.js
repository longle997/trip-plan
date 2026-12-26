import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const chrome = '/usr/bin/google-chrome'

async function useNominatimDisplayName(page) {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('tripplan-preview', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('trips', 'readwrite')
      const store = tx.objectStore('trips')
      const get = store.get('sample-trip')
      get.onsuccess = () => {
        const trip = get.result
        const activity = trip?.days?.[0]?.activities?.find(item => item.location === 'Shibuya' || item.location?.startsWith('Shibuya Crossing'))
        if (!activity) {
          reject(new Error('missing Shibuya activity'))
          return
        }
        activity.location = 'Shibuya Crossing, 2-chōme Dogenzaka, Shibuya City, Tokyo 150-0043, Japan'
        store.put(trip)
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    }
  }))
}

async function insertHotelBreak(page) {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('tripplan-preview', 1)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('trips', 'readwrite')
      const store = tx.objectStore('trips')
      const get = store.get('sample-trip')
      get.onsuccess = () => {
        const trip = get.result
        if (!trip?.days?.[0]) {
          reject(new Error('missing sample trip'))
          return
        }
        trip.days[0].activities.splice(2, 0, {
          id: 'hotel-break',
          part: 'Afternoon',
          name: 'Về khách sạn nghỉ ngơi',
          location: 'Asakusa, Tokyo',
          lat: 35.7148,
          lng: 139.7967,
          map: '',
          time: '13:00',
          note: '',
          values: {},
        })
        store.put(trip)
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    }
  }))
}

test('itinerary route overlay opens one Maps URL and splits multi-journey days', { skip: !existsSync(chrome) }, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'silent' })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const address = server.httpServer.address()
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await page.route('**/api/journey**', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ km: 18.4, metres: 18400 }),
      })
    })
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Mở chuyến đi mẫu' }).click()
    await page.locator('.work-area').waitFor()
    await useNominatimDisplayName(page)
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.work-area').waitFor()
    const trigger = page.getByRole('button', { name: /Xem lộ trình/ })
    await trigger.waitFor()
    assert.equal(await page.getByRole('link', { name: /Lộ trình đi/ }).count(), 0)
    await page.getByRole('status', { name: /Tổng quãng đường/ }).waitFor()
    assert.match(await page.getByRole('status', { name: /Tổng quãng đường/ }).innerText(), /Tổng 18,4 km/)
    await trigger.click()
    const overlay = page.getByRole('dialog', { name: /Lộ trình trong ngày/ })
    await overlay.waitFor()
    const desktopLayout = await overlay.evaluate(el => {
      const box = el.getBoundingClientRect()
      return {
        width: box.width,
        centerX: box.x + box.width / 2,
        centerY: box.y + box.height / 2,
      }
    })
    assert.ok(desktopLayout.width >= 560, `desktop overlay width ${desktopLayout.width}`)
    assert.ok(Math.abs(desktopLayout.centerX - 640) < 24, `desktop overlay not centered x=${desktopLayout.centerX}`)
    assert.ok(Math.abs(desktopLayout.centerY - 360) < 80, `desktop overlay not centered y=${desktopLayout.centerY}`)
    assert.equal(await overlay.getByRole('tab').count(), 0)
    assert.match(await overlay.locator('h2').innerText(), /^Lộ trình trong ngày$/)
    assert.match(await overlay.locator('.route-overlay-kicker').innerText(), /Tokyo/)
    assert.match(await overlay.getByRole('status').filter({ hasText: 'Quãng đường chặng' }).innerText(), /18,4 km/)
    const desktopStops = await overlay.locator('.route-stop-names').first().innerText()
    assert.match(desktopStops, /Asakusa/)
    assert.match(desktopStops, /Shibuya Crossing/)
    assert.doesNotMatch(desktopStops, /Dogenzaka/)
    assert.doesNotMatch(desktopStops, /150-0043/)
    const outbound = overlay.getByRole('link', { name: /Lộ trình đi/ })
    const inbound = overlay.getByRole('link', { name: /Lộ trình về/ })
    const going = await outbound.getAttribute('href')
    const back = await inbound.getAttribute('href')
    assert.match(going, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/)
    assert.match(going, /origin=35\.7148,139\.7967/)
    assert.match(going, /travelmode=driving/)
    assert.match(back, /destination=35\.7148,139\.7967/)
    assert.doesNotMatch(back, /waypoints=/)
    assert.equal(await overlay.getByRole('link').count(), 2)
    await page.keyboard.press('Escape')
    await overlay.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent), 'Xem lộ trình ngày 1')

    await insertHotelBreak(page)
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.work-area').waitFor()
    await page.getByRole('button', { name: /Xem lộ trình/ }).click()
    const split = page.getByRole('dialog', { name: /Lộ trình trong ngày/ })
    await split.waitFor()
    assert.match(await split.getByRole('tab', { name: /Chặng 1/ }).innerText(), /Chặng 1/)
    assert.match(await split.getByRole('tab', { name: /Chặng 2/ }).innerText(), /Chặng 2/)
    const firstGoing = await split.getByRole('link', { name: /Lộ trình đi/ }).getAttribute('href')
    await split.getByRole('tab', { name: /Chặng 2/ }).click()
    const secondGoing = await split.getByRole('link', { name: /Lộ trình đi/ }).getAttribute('href')
    assert.notEqual(firstGoing, secondGoing)
    assert.match(secondGoing, /origin=35\.7148,139\.7967/)
    await split.getByRole('button', { name: 'Đóng' }).click()
    await split.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: 'Tất cả ngày' }).first().click()
    assert.equal(await page.getByRole('button', { name: /Xem lộ trình/ }).count(), 2)
    await page.close()

    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await phone.route('**/api/journey**', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ km: 12.5, metres: 12500 }),
      })
    })
    await phone.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' })
    await phone.getByRole('button', { name: 'Mở chuyến đi mẫu' }).click()
    await phone.locator('.work-area').waitFor()
    await useNominatimDisplayName(phone)
    await phone.reload({ waitUntil: 'networkidle' })
    await phone.locator('.work-area').waitFor()
    await phone.getByRole('button', { name: /Xem lộ trình/ }).click()
    const sheet = phone.getByRole('dialog', { name: /Lộ trình trong ngày/ })
    await sheet.waitFor()
    const sheetLayout = await sheet.evaluate(el => {
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      return {
        width: box.width,
        x: box.x,
        y: box.y,
        bottom: style.bottom,
        margin: style.margin,
        radius: style.borderTopLeftRadius,
      }
    })
    assert.ok(sheetLayout.width >= 380)
    assert.equal(sheetLayout.bottom, '0px')
    assert.equal(sheetLayout.margin, '0px')
    assert.ok(sheetLayout.y > 400, `phone sheet should rise from the bottom y=${sheetLayout.y}`)
    assert.match(await sheet.locator('h2').innerText(), /^Lộ trình trong ngày$/)
    assert.match(await sheet.getByRole('status').filter({ hasText: 'Quãng đường chặng' }).innerText(), /12,5 km/)
    const phoneStops = await sheet.locator('.route-stop-names').first().innerText()
    assert.match(phoneStops, /Asakusa/)
    assert.match(phoneStops, /Shibuya Crossing/)
    assert.doesNotMatch(phoneStops, /Dogenzaka/)
    assert.doesNotMatch(phoneStops, /150-0043/)
    assert.match(await sheet.getByRole('link', { name: /Lộ trình đi/ }).getAttribute('href'), /maps\/dir\/\?api=1/)
    await phone.getByRole('button', { name: 'Đóng' }).click()
    await sheet.waitFor({ state: 'hidden' })
    await phone.close()
  } finally {
    await browser?.close()
    await server.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
