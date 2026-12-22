import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('read-only visitors can choose either itinerary layout', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = { mode: 'parts', columns: {}, days: [{ id: 'd', date: '', activities: [] }] }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    const toggle = html.match(/<div class="schedule-toggle"[\s\S]*?<\/div>/)?.[0] || ''
    assert.match(toggle, /aria-pressed="true"[^>]*><svg[^>]*aria-hidden="true"[\s\S]*?<\/svg>Theo buổi/)
    assert.match(toggle, /aria-pressed="false"[^>]*><svg[^>]*aria-hidden="true"[\s\S]*?<\/svg>Theo giờ/)
    assert.doesNotMatch(toggle, /disabled/)
  } finally { await server.close() }
})

function localToday() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

test('off-trip days hide the hôm nay label', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = { mode: 'parts', columns: {}, timeZone: 'UTC', days: [{ id: 'd1', date: '2020-01-01', activities: [{ id: 'a', name: 'Past' }] }] }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.doesNotMatch(html, /Hôm nay/)
  } finally { await server.close() }
})

test('on-trip days can show the hôm nay label', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const { isoDateInTimeZone } = await server.ssrLoadModule('/src/itineraryDay.js')
    const today = isoDateInTimeZone('UTC')
    const trip = { mode: 'parts', columns: {}, timeZone: 'UTC', days: [{ id: 'd1', date: today, activities: [{ id: 'a', name: 'Now' }] }, { id: 'd2', date: '2099-01-01', activities: [] }] }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.match(html, /Hôm nay/)
    assert.equal((html.match(/Hôm nay/g) || []).length, 2, 'mobile snap and desktop stepper each mark today')
  } finally { await server.close() }
})

test('itinerary offers day navigation and retains all-days view', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = { mode: 'parts', columns: {}, days: [{ id: 'd1', date: '2026-12-30', activities: [{ id: 'a', name: 'First' }] }, { id: 'd2', date: '2026-12-31', activities: [{ id: 'b', name: 'Second' }] }] }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: true, busy: false, save() {}, modal: {} }))
    assert.match(html, /Ngày trước/)
    assert.match(html, /Ngày tiếp theo/)
    assert.match(html, /Tất cả ngày/)
    assert.match(html, /First/)
    assert.match(html, /Buổi sáng/)
    assert.match(html, /period-heading-row/)
    assert.match(html, /period-heading-main/)
    assert.doesNotMatch(html, /Ghi chú chip|class="map-link"[^>]*>[\s\S]*Ghi chú/)
    assert.doesNotMatch(html, /leaflet|mapbox|google\.maps|in-app map/i)
    assert.doesNotMatch(html, /class="day-cell"/)
    assert.doesNotMatch(html, /class="block-cell"/)
    assert.doesNotMatch(html, /Second/)
  } finally { await server.close() }
})

test('itinerary opens on the day whose date is today', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const today = localToday()
    const trip = {
      id: 'today-trip',
      mode: 'parts',
      columns: {},
      days: [
        { id: 'd1', date: '1999-01-01', activities: [{ id: 'a', name: 'OldDay' }] },
        { id: 'd2', date: today, activities: [{ id: 'b', name: 'TodayAct' }] },
        { id: 'd3', date: '2099-01-01', activities: [{ id: 'c', name: 'FutureDay' }] },
      ],
    }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.match(html, /TodayAct/)
    assert.doesNotMatch(html, /OldDay/)
    assert.doesNotMatch(html, /FutureDay/)
    assert.match(html, /aria-pressed="true"[^>]*>[\s\S]*?Ngày 2/)
    assert.match(html, /class="day-current"[^>]*>Ngày 2/)
  } finally { await server.close() }
})

test('parts view groups activities by period without changing saved order', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const activities = [{ id: 'a', name: 'First morning', part: 'Morning' }, { id: 'b', name: 'Afternoon', part: 'Afternoon' }, { id: 'c', name: 'Second morning', part: 'Morning' }]
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip: { mode: 'parts', columns: {}, days: [{ id: 'd', date: '', activities }] }, editable: false, busy: false, modal: {} }))
    assert.equal((html.match(/Buổi sáng/g) || []).length, 1)
    assert.ok(html.indexOf('Second morning') < html.indexOf('Buổi chiều'))
    assert.deepEqual(activities.map(row => row.id), ['a', 'b', 'c'])
  } finally { await server.close() }
})

test('all-days groups identify each day including empty and undated days', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { DayGroup } = await server.ssrLoadModule('/src/Itinerary.jsx')
    assert.equal(typeof DayGroup, 'function')
    const html = renderToStaticMarkup(React.createElement('table', null,
      React.createElement(DayGroup, { day: { date: '2026-12-30' }, index: 0, allDays: true, columnCount: 5 }, React.createElement('tr', null, React.createElement('td', null, 'Activity'))),
      React.createElement(DayGroup, { day: { date: '' }, index: 1, allDays: true, columnCount: 5 }, React.createElement('tr', null, React.createElement('td', null, 'Empty')))))
    assert.match(html, /Ngày 1/)
    assert.match(html, /30\/12\/2026/)
    assert.match(html, /Ngày 2/)
    assert.ok(html.indexOf('Ngày 1') < html.indexOf('Activity'))
    assert.ok(html.indexOf('Activity') < html.indexOf('Ngày 2'))
  } finally { await server.close() }
})

test('mobile activity cards show custom fields without a notes disclosure', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = { mode: 'parts', columns: { itinerary: [{ id: 'c', name: 'Ghi riêng' }] }, days: [{ id: 'd', date: '2026-12-30', activities: [{ id: 'a', name: 'Ăn sáng', time: '06:00', location: 'Đà Lạt', note: 'Ghi chú riêng', values: { c: 'Mang nước' } }] }] }
    const props = { trip, editable: true, busy: false, modal: {}, save() {} }
    const html = renderToStaticMarkup(React.createElement(Itinerary, props))
    const summary = html.match(/<div class="itinerary-mobile-summary">[\s\S]*?(?=<dl class="itinerary-mobile-fields")/)?.[0] || ''
    assert.match(html, /class="itinerary-mobile-time">06:00<\/span>/)
    assert.match(summary, /Đà Lạt/)
    assert.match(summary, /Bản đồ/)
    const fields = html.match(/<dl class="itinerary-mobile-fields">[\s\S]*?<\/dl>/)?.[0] || ''
    assert.match(fields, /Mang nước/)
    assert.doesNotMatch(fields, /Ghi chú riêng|Đà Lạt|06:00/)
    assert.doesNotMatch(html, /<details class="mobile-card-details">/)
    assert.match(html, /class="notes-value"/)
    assert.doesNotMatch(html, /itinerary-mobile-note/)
    assert.match(html, /<td class="notes-value">[\s\S]*itinerary-note-disclosure[\s\S]*Ghi chú/)
    assert.equal((html.match(/<details class="itinerary-note-disclosure/g) || []).length, 1)
    assert.match(html, /itinerary-more-disclosure/)
    assert.match(html, /class="map-link"[\s\S]*Xem bản đồ/)
    assert.doesNotMatch(html, /leaflet|mapbox|google\.maps/i)
    assert.match(html, /Ghi chú · Ghi chú riêng/)
    assert.doesNotMatch(html, /<details[^>]*\sopen/)
    assert.match(html, /Ghi chú riêng/)
    const menu = html.match(/<details class="activity-actions-more">[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(menu, /Sửa hoạt động/)
    assert.match(menu, /Xóa hoạt động/)
    assert.match(html, /class="day-stepper"/)
    const viewer = renderToStaticMarkup(React.createElement(Itinerary, { ...props, editable: false }))
    assert.doesNotMatch(viewer, /activity-actions-more/)
  } finally { await server.close() }
})

test('activity form drops Chi tiết and Maps URL; note has no maxLength', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { ActivityForm } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const html = renderToStaticMarkup(React.createElement(ActivityForm, {
      days: [{ id: 'd', date: '2026-12-30', activities: [] }],
      dayId: 'd',
      activity: { name: 'Ăn sáng', location: 'Đà Lạt', note: 'n' },
      columns: [],
      hourly: false,
      onSave() {},
      close() {},
    }))
    assert.doesNotMatch(html, /Chi tiết/)
    assert.doesNotMatch(html, /Liên kết Google Maps/)
    assert.doesNotMatch(html, /name="detail"/)
    assert.match(html, /type="hidden" name="map"/)
    assert.match(html, /<textarea name="note"/)
    assert.doesNotMatch(html, /<textarea name="note"[^>]*maxLength/)
  } finally { await server.close() }
})

test('activity list hides detail, derives map from location, and hides empty mobile notes', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = {
      mode: 'parts',
      columns: {},
      days: [{
        id: 'd',
        date: '2026-12-30',
        activities: [{
          id: 'a',
          name: 'Ăn sáng',
          detail: 'Không hiện chi tiết',
          location: 'Đà Lạt',
          map: 'https://maps.google.com/?q=HoiAn',
          note: '',
          time: '07:00',
        }],
      }],
    }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.doesNotMatch(html, /Không hiện chi tiết/)
    assert.match(html, /q=HoiAn/)
    assert.doesNotMatch(html, /href="https:\/\/maps\.google\.com\/\?q=%C4%90%C3%A0%20L%E1%BA%A1t"/)
    assert.match(html, /class="notes-value">—/)
    assert.doesNotMatch(html, /class="itinerary-mobile-note"/)
    assert.doesNotMatch(html, /class="itinerary-note-disclosure"/)
  } finally { await server.close() }
})

test('past activity rows are marked so they can be greyed without changing chips', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const { rememberSelectedDay, resetSelectedDays } = await server.ssrLoadModule('/src/itineraryDay.js')
    resetSelectedDays()
    rememberSelectedDay('grey-trip', 'all')
    const today = localToday()
    const yesterday = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
    const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
    const trip = {
      id: 'grey-trip',
      mode: 'parts',
      columns: {},
      days: [
        { id: 'd1', date: yesterday, activities: [{ id: 'a1', name: 'YesterdayAct', time: '10:30', location: 'Shibuya', note: 'x' }] },
        { id: 'd2', date: today, activities: [{ id: 'a2', name: 'UntimedToday', location: '' }, { id: 'a3', name: 'MorningToday', time: '00:00', location: '' }] },
        { id: 'd3', date: tomorrow, activities: [{ id: 'a4', name: 'TomorrowAct', time: '08:00', location: '' }] },
      ],
    }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: true, busy: false, save() {}, modal: {} }))
    const rowFor = name => html.split(/<tr class="mobile-card-row/).slice(1)
      .map(chunk => `<tr class="mobile-card-row${chunk.split('</tr>')[0]}</tr>`)
      .find(row => row.includes(name)) || ''
    const yesterdayRow = rowFor('YesterdayAct')
    const untimedRow = rowFor('UntimedToday')
    const tomorrowRow = rowFor('TomorrowAct')
    assert.match(yesterdayRow, /class="mobile-card-row activity-past/)
    assert.match(yesterdayRow, /Xem bản đồ/)
    assert.match(yesterdayRow, /Xem thêm/)
    assert.doesNotMatch(yesterdayRow, /itinerary-mobile-note/)
    assert.match(yesterdayRow, /Sửa hoạt động/)
    assert.doesNotMatch(untimedRow, /activity-past/)
    assert.doesNotMatch(tomorrowRow, /activity-past/)
    assert.doesNotMatch(html, /<tr class="period-heading activity-past/)
  } finally { await server.close() }
})
