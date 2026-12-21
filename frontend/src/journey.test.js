import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { activityPlaces, clearJourneyCache, dayStops, formatKm, hotelLocation, loadDayJourney } from './journey.js'

test('hotel and activity places skip empty locations', () => {
  assert.equal(hotelLocation([{ location: '' }, { location: '  Asakusa, Tokyo  ' }]), 'Asakusa, Tokyo')
  assert.equal(hotelLocation([]), '')
  assert.deepEqual(activityPlaces({
    activities: [
      { location: 'Shibuya' },
      { location: '' },
      { location: '  ' },
      { location: 'Harajuku' },
    ],
  }), ['Shibuya', 'Harajuku'])
})

test('day stops wrap hotel around ordered places and hide when none exist', () => {
  const hotels = [{ location: 'Asakusa, Tokyo' }]
  assert.deepEqual(dayStops({
    activities: [{ location: 'Shibuya' }, { location: '' }, { location: 'Harajuku' }, { location: 'Shinjuku' }],
  }, hotels), ['Asakusa, Tokyo', 'Shibuya', 'Harajuku', 'Shinjuku', 'Asakusa, Tokyo'])
  assert.deepEqual(dayStops({ activities: [{ location: 'Shibuya' }] }, hotels), ['Asakusa, Tokyo', 'Shibuya', 'Asakusa, Tokyo'])
  assert.deepEqual(dayStops({ activities: [{ location: 'Shibuya' }, { location: 'Harajuku' }] }, []), ['Shibuya', 'Harajuku'])
  assert.deepEqual(dayStops({ activities: [{ location: 'Shibuya' }] }, []), ['Shibuya'])
  assert.deepEqual(dayStops({ activities: [{ location: '' }] }, hotels), [])
})

test('Vietnamese km labels hide empty and use a comma decimal', () => {
  assert.equal(formatKm(18), '18 km')
  assert.equal(formatKm(12.5), '12,5 km')
  assert.equal(formatKm(12.54), '12,5 km')
  assert.equal(formatKm(0), '')
  assert.equal(formatKm(null), '')
  assert.equal(formatKm(undefined), '')
})

test('loadDayJourney hides missing or unmeasurable totals', async () => {
  clearJourneyCache()
  assert.equal(await loadDayJourney(async () => ({ km: 18.4 }), ['A', 'B']), 18.4)
  assert.equal(await loadDayJourney(async () => ({ km: null }), ['C', 'D']), null)
  assert.equal(await loadDayJourney(async () => { throw new Error('nope') }, ['E', 'F']), null)
  assert.equal(await loadDayJourney(async () => ({ km: 18 }), ['Shibuya']), null)
})

test('journey chip matches Figma copy and stays off empty days', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { JourneyChip, DayGroup } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const chip = renderToStaticMarkup(React.createElement(JourneyChip, { dayIndex: 0, km: 18 }))
    assert.match(chip, /Tổng quãng đường · Ngày 1/)
    assert.match(chip, /18 km/)
    assert.match(chip, /class="journey-chip"/)
    assert.equal(renderToStaticMarkup(React.createElement(JourneyChip, { dayIndex: 0, km: null })), '')
    const group = renderToStaticMarkup(React.createElement('table', null,
      React.createElement(DayGroup, { day: { date: '2026-07-18' }, index: 0, allDays: true, columnCount: 5, journeyKm: 12.5 },
        React.createElement('tr', null, React.createElement('td', null, 'Activity')))))
    assert.match(group, /journey-day-row/)
    assert.match(group, /12,5 km/)
    const empty = renderToStaticMarkup(React.createElement('table', null,
      React.createElement(DayGroup, { day: { date: '2026-07-18' }, index: 1, allDays: true, columnCount: 5 },
        React.createElement('tr', null, React.createElement('td', null, 'Empty')))))
    assert.doesNotMatch(empty, /journey-chip/)
  } finally { await server.close() }
})
