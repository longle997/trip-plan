import { dayPinState } from './model.js'

export const JOURNEY_MODES = [
  { id: 'driving', label: 'ôtô', icon: 'car' },
  { id: 'bike', label: 'xe máy', icon: 'bike' },
  { id: 'foot', label: 'đi bộ', icon: 'walk' },
]
export const DEFAULT_JOURNEY_MODE = 'driving'
export const JOURNEY_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const STORAGE_PREFIX = 'tripplan:journey:'

const memory = new Map()
const pending = new Map()

export function journeyMode(value) {
  const id = String(value || '').trim().toLowerCase()
  return JOURNEY_MODES.some(mode => mode.id === id) ? id : DEFAULT_JOURNEY_MODE
}

export function pinCacheKey(pins) {
  return (pins || [])
    .map(pin => `${Number(pin.lat).toFixed(6)},${Number(pin.lng).toFixed(6)}`)
    .join('|')
}

export function journeyCacheKey({ tripId, dayId, pins, profile } = {}) {
  const trip = String(tripId || '').trim() || '_'
  const day = String(dayId || '').trim() || '_'
  return `${trip}|${day}|${pinCacheKey(pins)}|${journeyMode(profile)}`
}

function storage() {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

function readStored(key) {
  const mem = memory.get(key)
  if (mem && Number.isFinite(mem.km) && mem.km > 0 && Date.now() - mem.storedAt < JOURNEY_CACHE_TTL_MS) {
    return mem.km
  }
  const store = storage()
  if (!store) return null
  try {
    const raw = store.getItem(STORAGE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const km = Number(parsed?.km)
    const storedAt = Number(parsed?.storedAt)
    if (!Number.isFinite(km) || km <= 0 || !Number.isFinite(storedAt) || Date.now() - storedAt >= JOURNEY_CACHE_TTL_MS) {
      store.removeItem(STORAGE_PREFIX + key)
      memory.delete(key)
      return null
    }
    memory.set(key, { km, storedAt })
    return km
  } catch {
    return null
  }
}

function writeStored(key, km) {
  const storedAt = Date.now()
  memory.set(key, { km, storedAt })
  const store = storage()
  if (!store) return
  try {
    store.setItem(STORAGE_PREFIX + key, JSON.stringify({ km, storedAt }))
  } catch {
    /* quota / private mode */
  }
}

export function peekJourneyKm(pins, profile, meta = {}) {
  if (!Array.isArray(pins) || pins.length < 2) return null
  const cleaned = pins.filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (cleaned.length < 2) return null
  return readStored(journeyCacheKey({ ...meta, pins: cleaned, profile }))
}

export function clearJourneyCache() {
  pending.clear()
  memory.clear()
  const store = storage()
  if (!store) return
  const keys = []
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i)
    if (key && key.startsWith(STORAGE_PREFIX)) keys.push(key)
  }
  keys.forEach(key => store.removeItem(key))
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

export async function loadDayJourney(getDayJourney, pins, profile, meta = {}) {
  if (!Array.isArray(pins) || pins.length < 2 || typeof getDayJourney !== 'function') return null
  const cleaned = pins.filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (cleaned.length < 2) return null
  const mode = journeyMode(profile)
  const key = journeyCacheKey({ ...meta, pins: cleaned, profile: mode })
  const cached = readStored(key)
  if (cached != null) return cached
  if (pending.has(key)) return pending.get(key)
  const request = Promise.resolve()
    .then(() => getDayJourney(cleaned, mode))
    .then(body => {
      const km = Number(body?.km)
      if (!Number.isFinite(km) || km <= 0) return null
      writeStored(key, km)
      return km
    })
    .catch(() => null)
  pending.set(key, request)
  try {
    return await request
  } finally {
    pending.delete(key)
  }
}
