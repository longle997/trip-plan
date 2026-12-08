import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('secondary controls are in the mobile more menu and primary itinerary actions remain', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = { mode: 'parts', columns: {}, days: [{ id: 'd', date: '', activities: [] }] }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: true, busy: false, modal: {} }))
    const menu = html.match(/<details class="column-actions">[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(menu, /aria-label="Tùy chọn khác"/)
    assert.match(menu, /Thêm cột/)
    assert.match(menu, /Xóa cột/)
    assert.match(menu, /Cài đặt ngày/)
    assert.match(html, /Thêm ngày/)
    assert.match(html, /Thêm hoạt động/)
    assert.match(html, /Ngày trước/)
    const viewer = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.doesNotMatch(viewer, /Tùy chọn khác/)
  } finally { await server.close() }
})
