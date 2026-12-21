import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearWeatherCache,
  firstLocation,
  floorHour,
  hoursInPeriod,
  loadDayWeather,
  weatherForActivity,
  weatherForPeriod,
  weatherSummary,
} from './weather.js'

const hours = [
  { hour: '09:00', icon: 'sun', summary: '24°C · Nắng' },
  { hour: '10:00', icon: 'cloud', summary: '26°C · Mưa 20%' },
  { hour: '14:00', icon: 'sun', summary: '29°C · Nắng' },
  { hour: '19:00', icon: 'cloud', summary: '22°C · Mây' },
]

test('firstLocation uses the first non-empty địa điểm', () => {
  assert.equal(firstLocation([{ location: '  ' }, { location: 'Shibuya' }, { location: 'Harajuku' }]), 'Shibuya')
  assert.equal(firstLocation([{ location: '' }]), '')
})

test('period weather aligns to the shift hour range', () => {
  assert.equal(weatherForPeriod(hours, 'Morning', '10:30').hour, '10:00')
  assert.equal(weatherForPeriod(hours, 'Afternoon').hour, '14:00')
  assert.equal(weatherForPeriod(hours, 'Night', '19:00').hour, '19:00')
  assert.equal(hoursInPeriod(hours, 'Morning').length, 2)
  assert.equal(weatherForPeriod(hours, 'Morning', '10:30').summary, '26°C · Mưa 20%')
})

test('hourly weather matches Giờ bắt đầu and hides when untimed', () => {
  assert.equal(floorHour('10:30'), '10:00')
  assert.equal(weatherForActivity(hours, '14:00').hour, '14:00')
  assert.equal(weatherForActivity(hours, ''), null)
  assert.equal(weatherSummary(null), '')
})

test('loadDayWeather fails closed and does not call Open-Meteo from the browser', async () => {
  clearWeatherCache()
  const calls = []
  const ok = await loadDayWeather(async (date, location) => {
    calls.push([date, location])
    return { hours }
  }, '2026-07-18', 'Shibuya')
  assert.equal(ok.hours[0].hour, '09:00')
  const cached = await loadDayWeather(async () => { throw new Error('should use cache') }, '2026-07-18', 'Shibuya')
  assert.equal(cached, ok)
  assert.deepEqual(calls, [['2026-07-18', 'Shibuya']])
  assert.equal(await loadDayWeather(async () => { throw new Error('network') }, '2026-07-19', 'Kyoto'), null)
  assert.equal(await loadDayWeather(async () => ({ hours: [] }), '2026-07-20', 'Osaka'), null)
  assert.equal(await loadDayWeather(async () => hours, '', 'Shibuya'), null)
})
