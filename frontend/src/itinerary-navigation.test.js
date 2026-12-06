import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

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
    assert.doesNotMatch(html, /class="day-cell"/)
    assert.doesNotMatch(html, /class="block-cell"/)
    assert.doesNotMatch(html, /Second/)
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
