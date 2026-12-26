import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const chrome = '/usr/bin/google-chrome'

test('mobile day strip, subtab selection and itinerary actions retain their layout', { skip: !existsSync(chrome), timeout: 60000 }, async () => {
  const previous = process.env.VITE_API_BASE_URL
  process.env.VITE_API_BASE_URL = ''
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'silent' })
  let browser
  try {
    await server.listen()
    browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] })
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Mở chuyến đi mẫu' }).click()
    await page.locator('.work-area').waitFor()
    const mobileDays = page.locator('.mobile-day-navigation')
    assert.equal(await mobileDays.isVisible(), true)
    assert.equal(await page.locator('.day-stepper').isVisible(), false)
    const all = mobileDays.getByRole('button', { name: 'Tất cả ngày' })
    const strip = mobileDays.locator('.mobile-day-strip')
    const assertCentered = async () => {
      const distance = await strip.evaluate(element => {
        const viewport = element.getBoundingClientRect()
        const selected = element.querySelector('[aria-pressed="true"]').getBoundingClientRect()
        return Math.abs((viewport.left + viewport.right - selected.left - selected.right) / 2)
      })
      assert.ok(distance < 2, `selected day is ${distance}px from the center`)
    }
    await assertCentered()
    assert.equal(await strip.locator('[aria-pressed="true"]').evaluate(e => getComputedStyle(e).opacity), '1')
    assert.equal(await strip.locator('[aria-pressed="false"]').first().evaluate(e => getComputedStyle(e).opacity), '0.6')
    const allRect = await all.boundingBox()
    const stripRect = await strip.boundingBox()
    assert.ok(allRect.x + allRect.width <= stripRect.x)
    await mobileDays.getByRole('button', { name: /Ngày 2/ }).focus()
    await page.keyboard.press('Enter')
    assert.equal(await mobileDays.getByRole('button', { name: /Ngày 2/ }).getAttribute('aria-pressed'), 'true')
    await assertCentered()
    await all.click()
    assert.equal(await all.getAttribute('aria-pressed'), 'true')
    await page.waitForFunction(() => {
      const strip = document.querySelector('.mobile-day-navigation .mobile-day-strip')
      const first = strip?.querySelector('.mobile-day-button')
      return Boolean(strip && first && !strip.classList.contains('has-selected-day') && getComputedStyle(first).opacity === '1')
    })
    assert.equal(await strip.locator('.mobile-day-button').first().evaluate(e => getComputedStyle(e).opacity), '1')
    await mobileDays.getByRole('button', { name: /Ngày 1/ }).click()
    const actions = page.locator('.itinerary-mobile-actions:visible').first()
    const card = page.locator('.itinerary-table .mobile-card-row:visible').first()
    const mapChip = actions.locator('.map-link')
    const moreChip = actions.locator('.itinerary-more-disclosure')
    const map = await mapChip.boundingBox()
    const more = await moreChip.boundingBox()
    assert.equal(await actions.locator('.itinerary-mobile-note').count(), 0)
    assert.ok(map && more)
    assert.ok(more.x >= map.x + map.width || more.y >= map.y)
    const offset = async (chip, root) => {
      const [chipBox, rootBox] = await Promise.all([chip.boundingBox(), root.boundingBox()])
      return chipBox && rootBox ? { x: chipBox.x - rootBox.x, y: chipBox.y - rootBox.y } : null
    }
    const stay = (before, after, label) => {
      assert.ok(before && after, `${label} missing`)
      assert.ok(Math.abs(after.x - before.x) < 1, `${label} x jumped ${before.x} -> ${after.x}`)
      assert.ok(Math.abs(after.y - before.y) < 1, `${label} y jumped ${before.y} -> ${after.y}`)
    }
    const assertChipRow = async (view, width) => {
      await view.setViewportSize({ width, height: 896 })
      const rowActions = view.locator('.itinerary-mobile-actions:visible').first()
      const rowCard = view.locator('.itinerary-table .mobile-card-row:visible').first()
      const rowMapChip = rowActions.locator('.map-link')
      const rowMoreChip = rowActions.locator('.itinerary-more-disclosure')
      const rowMap = await rowMapChip.boundingBox()
      const rowMore = await rowMoreChip.boundingBox()
      const rowCardBox = await rowCard.boundingBox()
      assert.ok(rowMap && rowMore)
      assert.ok(Math.abs(rowMap.y - rowMore.y) < 2, `chips wrapped at ${width}px (${rowMap.y} vs ${rowMore.y})`)
      assert.ok(rowMore.x >= rowMap.x + rowMap.width - 1, `Xem thêm is not after Xem bản đồ at ${width}px`)
      const rowRightGap = rowCardBox.x + rowCardBox.width - (rowMore.x + rowMore.width)
      const rowLeftGap = rowMap.x - rowCardBox.x
      assert.ok(rowRightGap < 16, `Xem thêm is ${rowRightGap}px from the card’s right edge at ${width}px`)
      assert.ok(rowLeftGap > rowRightGap + 24, `chip pair is centered or left at ${width}px (left ${rowLeftGap}, right ${rowRightGap})`)
      const moreBefore = await offset(rowMoreChip, rowCard)
      const mapBefore = await offset(rowMapChip, rowCard)
      await rowMoreChip.click()
      stay(mapBefore, await offset(rowMapChip, rowCard), `Xem bản đồ at ${width}px`)
      stay(moreBefore, await offset(rowMoreChip, rowCard), `Xem thêm at ${width}px`)
      const body = rowActions.locator('.itinerary-more-body')
      assert.equal(await body.isVisible(), true)
      const bodyBox = await body.boundingBox()
      assert.ok(bodyBox.x - rowCardBox.x < 16, `details left inset ${bodyBox.x - rowCardBox.x}px at ${width}px`)
      assert.ok(bodyBox.width > rowCardBox.width * 0.8, `details width ${bodyBox.width} vs card ${rowCardBox.width} at ${width}px`)
      assert.match(await rowMoreChip.evaluate(e => getComputedStyle(e).transform), /none/)
      await rowMoreChip.click()
    }
    await assertChipRow(page, 375)
    await assertChipRow(page, 390)
    await assertChipRow(page, 414)
    const green = 'rgb(25, 77, 58)'
    const assertGreen = async locator => {
      await locator.evaluate(async element => {
        for (let frame = 0; frame < 45; frame++) {
          if (getComputedStyle(element).backgroundColor === 'rgb(25, 77, 58)') return
          await new Promise(window.requestAnimationFrame)
        }
      })
      assert.equal(await locator.evaluate(e => getComputedStyle(e).backgroundColor), green)
    }
    const schedule = page.locator('.schedule-toggle')
    await assertGreen(schedule.getByRole('button', { name: 'Theo buổi' }))
    await schedule.getByRole('button', { name: 'Theo giờ' }).click()
    await assertGreen(schedule.getByRole('button', { name: 'Theo giờ' }))
    for (const [section, selected, alternate] of [['expenses', 'Khoản chi', 'Đóng góp & quyết toán'], ['transit', 'Phương tiện', 'Xe thuê'], ['favourite', 'Check-in', 'Ăn uống']]) {
      await page.locator(`.section-nav[data-section=${section}]:visible`).first().click()
      await assertGreen(page.getByRole('button', { name: selected, exact: section !== 'favourite' }).first())
      if (section === 'expenses') {
        const expenseCard = page.locator('.expense-table .mobile-card-row:visible').first()
        const detail = expenseCard.locator('.mobile-card-details > summary')
        await detail.scrollIntoViewIfNeeded()
        const beforeDetail = await offset(detail, expenseCard)
        await detail.click()
        stay(beforeDetail, await offset(detail, expenseCard), 'Xem chi tiết')
        await detail.click()
      }
      const option = page.getByRole('button', { name: alternate, exact: section !== 'favourite' }).first()
      await option.click()
      await assertGreen(option)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.locator('.section-nav[data-section=itinerary]:visible').first().click()
    assert.equal(await page.locator('.day-stepper').isVisible(), true)
    assert.equal(await mobileDays.isVisible(), false)
    const desktopAll = page.locator('.day-desktop-all')
    const dayNavRect = await page.locator('.day-navigation').boundingBox()
    const desktopAllRect = await desktopAll.boundingBox()
    const toggleRect = await page.locator('.schedule-toggle').boundingBox()
    assert.ok(desktopAllRect.x >= dayNavRect.x && desktopAllRect.x + desktopAllRect.width <= dayNavRect.x + dayNavRect.width)
    assert.ok(Math.abs(dayNavRect.y + dayNavRect.height / 2 - toggleRect.y - toggleRect.height / 2) < 2)
    assert.equal(await page.locator('.schedule-toggle button.active').evaluate(e => getComputedStyle(e).backgroundColor), green)
    await desktopAll.focus()
    await page.keyboard.press('Enter')
    assert.equal(await desktopAll.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.getByRole('button', { name: 'Ngày tiếp theo' }).isDisabled(), true)
    await desktopAll.click()
    assert.equal(await desktopAll.getAttribute('aria-pressed'), 'false')
    await page.getByRole('button', { name: 'Ngày tiếp theo' }).click()
    assert.match(await page.locator('.day-current').innerText(), /Ngày 2/)
    await page.close()
    const owner = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    await owner.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'networkidle' })
    await owner.getByRole('button', { name: 'Đăng nhập', exact: true }).first().click()
    await owner.getByRole('button', { name: 'Đăng nhập bản thử' }).click()
    await owner.getByRole('button', { name: 'Mở chuyến đi mẫu' }).click()
    await owner.locator('.work-area').waitFor()
    await owner.locator('.mobile-day-navigation').getByRole('button', { name: /Ngày 1/ }).click()
    await assertChipRow(owner, 375)
    await assertChipRow(owner, 390)
    await assertChipRow(owner, 414)
    await owner.setViewportSize({ width: 390, height: 844 })
    for (let index = 0; index < 4; index++) {
      await owner.getByRole('button', { name: 'Thêm ngày', exact: true }).first().dispatchEvent('click')
      await owner.locator('dialog form').evaluate(form => form.requestSubmit())
      await owner.locator('dialog').waitFor({ state: 'hidden' })
    }
    const visibility = await owner.locator('.mobile-day-strip').evaluate(element => {
      const strip = element.getBoundingClientRect()
      const selected = element.querySelector('[aria-pressed="true"]').getBoundingClientRect()
      return { stripLeft: strip.left, stripRight: strip.right, selectedLeft: selected.left, selectedRight: selected.right }
    })
    assert.ok(visibility.selectedLeft >= visibility.stripLeft - 1 && visibility.selectedRight <= visibility.stripRight + 1)
    const lastCenterDistance = await owner.locator('.mobile-day-strip').evaluate(element => {
      const strip = element.getBoundingClientRect()
      const selected = element.querySelector('[aria-pressed="true"]').getBoundingClientRect()
      return Math.abs((strip.left + strip.right - selected.left - selected.right) / 2)
    })
    assert.ok(lastCenterDistance < 2, `last day is ${lastCenterDistance}px from the center`)
    assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    const scrollStrip = owner.locator('.mobile-day-strip')
    const bounds = await scrollStrip.boundingBox()
    const beforeSwipe = await scrollStrip.evaluate(element => element.scrollLeft)
    const client = await owner.context().newCDPSession(owner)
    const x = bounds.x + 30
    const y = bounds.y + bounds.height / 2
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 8; step++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + step * 15, y }] })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    assert.ok(await scrollStrip.evaluate(element => element.scrollLeft) < beforeSwipe)
    await owner.close()
  } finally {
    await browser?.close()
    await server.close()
    if (previous === undefined) delete process.env.VITE_API_BASE_URL
    else process.env.VITE_API_BASE_URL = previous
  }
})
