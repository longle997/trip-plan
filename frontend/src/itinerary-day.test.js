import test from 'node:test'
import assert from 'node:assert/strict'
import { forgetSelectedDay, initialSelectedDayId, isPastActivity, localIsoDate, rememberSelectedDay, resetSelectedDays } from './itineraryDay.js'

const days = [
  { id: 'd1', date: '2026-01-01' },
  { id: 'd2', date: '2026-01-02' },
  { id: 'd3', date: '2026-01-03' },
]

test('local iso date uses the device calendar day, not UTC', () => {
  assert.equal(localIsoDate(new Date(2026, 0, 2, 0, 30)), '2026-01-02')
  assert.equal(localIsoDate(new Date(2026, 0, 2, 23, 30)), '2026-01-02')
})

test('opening lịch trình selects the day whose date is today', () => {
  resetSelectedDays()
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02' }), 'd2')
})

test('opening lịch trình keeps the first day when today is not on the trip', () => {
  resetSelectedDays()
  assert.equal(initialSelectedDayId(days, { today: '2026-12-19' }), 'd1')
  assert.equal(initialSelectedDayId([], { today: '2026-01-02' }), 'all')
  assert.equal(initialSelectedDayId([{ id: 'd1', date: '' }], { today: '2026-01-02' }), 'd1')
})

test('past activities are yesterday, or today after Giờ bắt đầu', () => {
  const now = new Date(2026, 11, 19, 14, 30)
  assert.equal(isPastActivity('2026-12-18', '18:00', now), true)
  assert.equal(isPastActivity('2026-12-18', '', now), true)
  assert.equal(isPastActivity('2026-12-19', '10:30', now), true)
  assert.equal(isPastActivity('2026-12-19', '14:30', now), false)
  assert.equal(isPastActivity('2026-12-19', '18:00', now), false)
  assert.equal(isPastActivity('2026-12-19', '', now), false)
  assert.equal(isPastActivity('2026-12-20', '08:00', now), false)
  assert.equal(isPastActivity('', '08:00', now), false)
})

test('a remembered day choice stays until the trip is left', () => {
  resetSelectedDays()
  rememberSelectedDay('trip-a', 'all')
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02', tripId: 'trip-a' }), 'all')
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02', tripId: 'trip-b' }), 'd2')
  forgetSelectedDay('trip-a')
  assert.equal(initialSelectedDayId(days, { today: '2026-01-02', tripId: 'trip-a' }), 'd2')
})
