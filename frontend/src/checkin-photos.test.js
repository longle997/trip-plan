import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const chrome = '/usr/bin/google-chrome'

test('mobile check-in photos persist and favourite card actions are aligned', { skip: !existsSync(chrome), timeout: 60000 }, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'silent' })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).first().click()
    await page.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
    await page.getByRole('button', { name: 'Mở chuyến đi mẫu' }).click()
    await page.locator('.section-nav[data-section=favourite]:visible').first().click()
    await page.getByRole('button', { name: 'Thêm địa điểm', exact: true }).click()
    const dialog = page.locator('dialog')
    await dialog.locator('input[name=place]').fill('Địa điểm thử ảnh')
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2; c.height = 2; return c.toDataURL('image/png').split(',')[1] })
    await dialog.locator('input[type=file]').setInputFiles({ name: 'place.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
    await dialog.locator('form').evaluate(form => form.requestSubmit())
    await dialog.waitFor({ state: 'hidden' })
    const card = page.locator('.favourite-card').filter({ hasText: 'Địa điểm thử ảnh' })
    await card.getByRole('button', { name: 'Xem ảnh địa điểm 1' }).waitFor()
    const thumbnail = await card.getByRole('button', { name: 'Xem ảnh địa điểm 1' }).boundingBox()
    const cardBounds = await card.boundingBox()
    assert.ok(thumbnail.width < cardBounds.width / 2)
    const map = await card.locator('.map-link').first().boundingBox()
    const more = await card.locator('.favourite-add-more summary').boundingBox()
    assert.ok(Math.abs(more.y + more.height / 2 - map.y - map.height / 2) < 3 && map.x + map.width <= more.x + 1)
    await card.locator('.favourite-add-more summary').click()
    const add = await card.getByRole('button', { name: 'Thêm ảnh' }).boundingBox()
    assert.ok(add)
    assert.equal(await page.locator('.favourite-number').count(), 0)
    await card.scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollBy(0, 250))
    await page.screenshot({ path: '/tmp/checkin-card-after-mobile.png' })
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.section-nav[data-section=favourite]:visible').first().click()
    await card.getByRole('button', { name: 'Xem ảnh địa điểm 1' }).click()
    await dialog.getByRole('button', { name: 'Xóa ảnh' }).click()
    await dialog.getByRole('button', { name: 'Xóa ảnh' }).click()
    await dialog.waitFor({ state: 'hidden' })
    assert.equal(await card.getByRole('button', { name: 'Xem ảnh địa điểm 1' }).count(), 0)
    await page.getByRole('button', { name: /Ăn uống/ }).click()
    await page.getByRole('button', { name: 'Thêm quán', exact: true }).click()
    await dialog.locator('input[name=name]').fill('Quán ăn thử')
    await dialog.locator('form').evaluate(form => form.requestSubmit())
    await dialog.waitFor({ state: 'hidden' })
    const food = page.locator('.favourite-food-card').first()
    await food.waitFor()
    const title = await food.locator('h3').boundingBox()
    const checkbox = await food.locator('.favourite-eaten').boundingBox()
    assert.ok(checkbox.y >= title.y + title.height - 1)
    const foodMap = await food.locator('.map-link').first().boundingBox()
    const foodMore = await food.locator('.favourite-add-more summary').boundingBox()
    assert.ok(Math.abs(foodMore.y + foodMore.height / 2 - foodMap.y - foodMap.height / 2) < 3 && foodMap.x + foodMap.width <= foodMore.x + 1)
    await food.locator('.favourite-add-more summary').click()
    const foodAdd = await food.getByRole('button', { name: 'Thêm ảnh' }).boundingBox()
    assert.ok(foodAdd)
    await food.scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollBy(0, 250))
    await page.screenshot({ path: '/tmp/food-card-after-mobile.png' })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.screenshot({ path: '/tmp/food-card-after-desktop.png' })
  } finally {
    await browser?.close()
    await server.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
