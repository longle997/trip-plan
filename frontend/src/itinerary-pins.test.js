import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { pinMapUrl } from './model.js'

function pin(name, lat, lng) {
  return { location: name, lat, lng, map: pinMapUrl(lat, lng, name) }
}

test('activity form uses a Nominatim picker and keeps a stored Maps URL', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { ActivityForm, default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const html = renderToStaticMarkup(React.createElement(ActivityForm, {
      days: [{ id: 'd', date: '2026-12-30', activities: [] }],
      dayId: 'd',
      activity: { name: 'Ăn sáng', location: 'Thé Villa', note: 'n' },
      city: 'Đà Lạt',
      columns: [],
      hourly: false,
      onSave() {},
      close() {},
    }))
    assert.match(html, /Tìm địa điểm hoặc nhập địa chỉ/)
    assert.match(html, /Lưu tên địa điểm không ghim vị trí/)
    assert.match(html, /name="location"/)
    assert.match(html, /type="hidden" name="lat"/)
    assert.match(html, /type="hidden" name="map"/)
    assert.doesNotMatch(html, /Liên kết Google Maps/)
    assert.doesNotMatch(html, /Ghi chú chip/)
    const trip = {
      mode: 'parts',
      columns: {},
      hotels: [pin('Khách sạn Đà Lạt', 11.94, 108.44)],
      days: [{
        id: 'd',
        date: '2026-12-30',
        activities: [
          { id: 'a', name: 'Thé Villa', location: 'Thé Villa', ...pin('Thé Villa', 11.9416, 108.4383), note: '', time: '10:00' },
          { id: 'b', name: 'Hồ Xuân Hương', location: 'Sacred Heart School, Kitazato Street, Shirokane, Minato, Tokyo, 108-0072, Nhật Bản', ...pin('Sacred Heart School, Kitazato Street, Shirokane, Minato, Tokyo, 108-0072, Nhật Bản', 11.947, 108.442), note: '', time: '14:00' },
        ],
      }],
    }
    const view = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.match(view, /Xem lộ trình/)
    assert.doesNotMatch(view, /Lộ trình đi/)
    assert.doesNotMatch(view, /Lộ trình về/)
    assert.doesNotMatch(view, /maps\/dir\/\?api=1/)
    assert.doesNotMatch(view, /journey-mode/)
    assert.doesNotMatch(view, /aria-label="ôtô"/)
    assert.doesNotMatch(view, /aria-label="xe máy"/)
    assert.doesNotMatch(view, /aria-label="đi bộ"/)
    assert.match(view, /Xem bản đồ/)
    assert.match(view, /maps\/search\/\?api=1&amp;query=Th%C3%A9%20Villa/)
    assert.doesNotMatch(view, /maps\/search\/\?api=1&amp;query=11\.9416,108\.4383/)
    assert.match(view, /Xem thêm|itinerary-more-disclosure|notes-value/)
    assert.doesNotMatch(view, /Ghi chú chip|class="map-link"[^>]*>[\s\S]*Ghi chú/)
    assert.doesNotMatch(view, /leaflet|mapbox|in-app map/i)
    assert.match(view, /title="Sacred Heart School, Kitazato Street, Shirokane, Minato, Tokyo, 108-0072, Nhật Bản"/)
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
    assert.match(css, /\.location-value \{[\s\S]*?text-overflow:\s*ellipsis/)
    assert.match(css, /\.itinerary-location-line > span:not\(\.activity-weather\) \{[\s\S]*?text-overflow:\s*ellipsis/)
    assert.match(css, /\.day-route-tools \{\s*flex-wrap:\s*nowrap/)
    assert.match(css, /\.day-route-meter \{[\s\S]*?flex-direction:\s*row/)
    const skippedFirst = renderToStaticMarkup(React.createElement(Itinerary, {
      trip: { ...trip, hotels: [{ location: '43/12 Vạn Hạnh, Đà Lạt' }, pin('Khách sạn Đà Lạt', 11.94, 108.44)] },
      editable: false, busy: false, modal: {},
    }))
    assert.match(skippedFirst, /Xem lộ trình/)
    assert.doesNotMatch(skippedFirst, /Lộ trình đi/)
    const unpinned = renderToStaticMarkup(React.createElement(Itinerary, {
      trip: { ...trip, hotels: [{ location: 'Đà Lạt' }], days: [{ id: 'd', date: '2026-12-30', activities: [{ id: 'a', name: 'Text', location: 'Thé Villa', note: '', time: '10:00' }] }] },
      editable: false, busy: false, modal: {},
    }))
    assert.doesNotMatch(unpinned, /Xem lộ trình/)
    assert.doesNotMatch(unpinned, /Lộ trình đi/)
    assert.doesNotMatch(unpinned, /Lộ trình về/)
    const hotelOnly = renderToStaticMarkup(React.createElement(Itinerary, {
      trip: { ...trip, days: [{ id: 'd', date: '2026-12-30', activities: [] }] },
      editable: false, busy: false, modal: {},
    }))
    assert.doesNotMatch(hotelOnly, /Xem lộ trình/)
    assert.doesNotMatch(hotelOnly, /Lộ trình đi/)
    assert.doesNotMatch(hotelOnly, /journey-chip/)
  } finally { await server.close() }
})

test('days with enough activity pins show one route button and keep Maps links in the overlay', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary, DayRouteTools } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const { deriveDayRoute } = await server.ssrLoadModule('/src/dayRoute.js')
    const activities = Array.from({ length: 10 }, (_, i) => ({
      id: `a${i}`,
      name: `Stop ${i + 1}`,
      time: '09:00',
      note: '',
      ...pin(`Stop ${i + 1}`, 11.9 + i * 0.01, 108.4),
    }))
    const trip = {
      mode: 'parts',
      columns: {},
      hotels: [pin('Hotel', 11.94, 108.44)],
      days: [{ id: 'd', date: '2026-12-30', activities }],
    }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.match(html, /Xem lộ trình/)
    assert.doesNotMatch(html, /Lộ trình đi/)
    assert.doesNotMatch(html, /9 điểm đầu/)
    assert.doesNotMatch(html, /day-route-tools-split/)
    const dayRoute = deriveDayRoute(trip.days[0], trip.hotels)
    const overlay = renderToStaticMarkup(React.createElement(DayRouteTools, {
      dayRoute,
      dayIndex: 0,
      open: true,
      onOpenChange() {},
    }))
    assert.match(overlay, /Lộ trình đi/)
    assert.match(overlay, /Lộ trình về/)
    assert.match(overlay, /maps\/dir\/\?api=1/)
    assert.match(overlay, /Phần 1\//)
    const empty = renderToStaticMarkup(React.createElement(DayRouteTools, { dayRoute: { journeys: [] } }))
    assert.equal(empty, '')
  } finally { await server.close() }
})
