import { dayPinState } from './model.js'

export const JOURNEY_MODES = [
  { id: 'driving', label: 'ôtô' },
  { id: 'bike', label: 'xe máy' },
  { id: 'foot', label: 'đi bộ' },
]
export const DEFAULT_JOURNEY_MODE = 'driving'

const pending = new Map()

export function journeyMode(value) {
  const id = String(value || '').trim().toLowerCase()
  return JOURNEY_MODES.some(mode => mode.id === id) ? id : DEFAULT_JOURNEY_MODE
}

export function clearJourneyCache() {
  pending.clear()
}

export function hotelLocation(hotels) {
  for (const hotel of hotels || []) {
    const place = String(hotel?.location || '').trim()
    if (place) return place
  }
  return ''
}

export function activityPlaces(day) {
  const places = []
  for (const activity of day?.activities || []) {
    const place = String(activity?.location || '').trim()
    if (place) places.push(place)
  }
  return places
}

export function dayStops(day, hotels) {
  return dayPinState(day, hotels).pins
}

export function formatKm(km) {
  const value = Number(km)
  if (!Number.isFinite(value) || value <= 0) return ''
  const rounded = Math.round(value * 10) / 10
  if (rounded <= 0) return ''
  const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 0 }).format(rounded)
  return `${number} km`
}

export function pinCacheKey(pins) {
  return (pins || [])
    .map(pin => `${Number(pin.lat).toFixed(6)},${Number(pin.lng).toFixed(6)}`)
    .join('|')
}

export async function loadDayJourney(getDayJourney, pins, profile) {
  if (!Array.isArray(pins) || pins.length < 2 || typeof getDayJourney !== 'function') return null
  const cleaned = pins.filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (cleaned.length < 2) return null
  const mode = journeyMode(profile)
  const key = `${mode}|${pinCacheKey(cleaned)}`
  if (pending.has(key)) return pending.get(key)
  const request = Promise.resolve()
    .then(() => getDayJourney(cleaned, mode))
    .then(body => {
      const km = Number(body?.km)
      return Number.isFinite(km) && km > 0 ? km : null
    })
    .catch(() => null)
  pending.set(key, request)
  const result = await request
  if (result == null) pending.delete(key)
  return result
}
