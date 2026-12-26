import { asPin, hotelPin } from './model.js'
import { ROUTE_MODEL_VERSION, deriveDayRoute } from './dayRoute.js'

export const JOURNEY_MODES = [
  { id: 'driving', label: 'ôtô', icon: 'car' },
  { id: 'bike', label: 'xe máy', icon: 'bike' },
  { id: 'foot', label: 'đi bộ', icon: 'walk' },
]
export const DEFAULT_JOURNEY_MODE = 'driving'
export const JOURNEY_CACHE_TTL_MS = 24 * 60 * 60 * 1000
const STORAGE_PREFIX = 'tripplan:journey:'
const HOTEL_STORAGE_PREFIX = 'tripplan:hotel-pin:'
const hotelMemory = new Map()
const hotelPending = new Map()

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

export const OSRM_MAX_PINS = 40

export function journeyCacheKey({ tripId, dayId, pins, profile } = {}) {
  const trip = String(tripId || '').trim() || '_'
  const day = String(dayId || '').trim() || '_'
  return `${trip}|${day}|${pinCacheKey(pins)}|${journeyMode(profile)}|${ROUTE_MODEL_VERSION}`
}

export function partitionRoutePins(pins, max = OSRM_MAX_PINS) {
  const list = (pins || []).filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (list.length <= max) return list.length ? [list] : []
  const chunks = []
  let start = 0
  while (start < list.length - 1) {
    const end = Math.min(start + max - 1, list.length - 1)
    chunks.push(list.slice(start, end + 1))
    if (end >= list.length - 1) break
    start = end
  }
  return chunks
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
    return mem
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
    const record = {
      km,
      storedAt,
      metres: Number.isFinite(Number(parsed?.metres)) ? Number(parsed.metres) : null,
      legs: Array.isArray(parsed?.legs) ? parsed.legs.map(Number) : null,
    }
    memory.set(key, record)
    return record
  } catch {
    return null
  }
}

function writeStored(key, record) {
  const storedAt = Date.now()
  const value = { ...record, storedAt }
  memory.set(key, value)
  const store = storage()
  if (!store) return
  try {
    store.setItem(STORAGE_PREFIX + key, JSON.stringify(value))
  } catch {
    /* quota / private mode */
  }
}

export function peekJourneyKm(pins, profile, meta = {}) {
  return peekJourneyRecord(pins, profile, meta)?.km ?? null
}

export function peekJourneyRecord(pins, profile, meta = {}) {
  if (!Array.isArray(pins) || pins.length < 2) return null
  const cleaned = pins.filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (cleaned.length < 2) return null
  const record = readStored(journeyCacheKey({ ...meta, pins: cleaned, profile }))
  if (!record || !Number.isFinite(record.km) || record.km <= 0) return null
  return record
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
    const place = String(hotel?.location || hotel?.name || '').trim()
    if (place) return place
  }
  return ''
}

export function hotelSearchQuery(hotels) {
  return hotelLocation(hotels)
}

function hotelCacheKey(query, city) {
  return `${String(query || '').trim().toLowerCase()}|${String(city || '').trim().toLowerCase()}`
}

function readHotelStored(key) {
  const mem = hotelMemory.get(key)
  if (mem?.pin && Date.now() - mem.storedAt < JOURNEY_CACHE_TTL_MS) return mem.pin
  const store = storage()
  if (!store) return null
  try {
    const raw = store.getItem(HOTEL_STORAGE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const pin = asPin(parsed?.lat, parsed?.lng, parsed?.name)
    const storedAt = Number(parsed?.storedAt)
    if (!pin || !Number.isFinite(storedAt) || Date.now() - storedAt >= JOURNEY_CACHE_TTL_MS) {
      store.removeItem(HOTEL_STORAGE_PREFIX + key)
      hotelMemory.delete(key)
      return null
    }
    hotelMemory.set(key, { pin, storedAt })
    return pin
  } catch {
    return null
  }
}

function writeHotelStored(key, pin) {
  const storedAt = Date.now()
  hotelMemory.set(key, { pin, storedAt })
  const store = storage()
  if (!store) return
  try {
    store.setItem(HOTEL_STORAGE_PREFIX + key, JSON.stringify({ lat: pin.lat, lng: pin.lng, name: pin.name, storedAt }))
  } catch {
    /* quota / private mode */
  }
}

export function clearHotelPinCache() {
  hotelPending.clear()
  hotelMemory.clear()
  const store = storage()
  if (!store) return
  const keys = []
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i)
    if (key && key.startsWith(HOTEL_STORAGE_PREFIX)) keys.push(key)
  }
  keys.forEach(key => store.removeItem(key))
}

export async function resolveHotelPin(hotels, city, searchPlaces) {
  const stored = hotelPin(hotels)
  if (stored) return stored
  const query = hotelSearchQuery(hotels)
  if (query.length < 4 || typeof searchPlaces !== 'function') return null
  const key = hotelCacheKey(query, city)
  const cached = readHotelStored(key)
  if (cached) return cached
  if (hotelPending.has(key)) return hotelPending.get(key)
  const named = String((hotels || []).find(hotel => String(hotel?.name || '').trim())?.name || query).trim()
  const request = Promise.resolve()
    .then(() => searchPlaces(query, city, { provider: 'nominatim' }))
    .then(body => {
      const row = Array.isArray(body?.suggestions) ? body.suggestions[0] : null
      const pin = asPin(row?.lat, row?.lng, named)
      if (!pin) return null
      writeHotelStored(key, pin)
      return pin
    })
    .catch(() => null)
  hotelPending.set(key, request)
  try {
    return await request
  } finally {
    hotelPending.delete(key)
  }
}

export function activityPlaces(day) {
  const places = []
  for (const activity of day?.activities || []) {
    const place = String(activity?.location || '').trim()
    if (place) places.push(place)
  }
  return places
}

export function dayStops(day, hotels, resolvedHotel) {
  return deriveDayRoute(day, hotels, resolvedHotel).canonicalPins
}

export function formatKm(km) {
  const value = Number(km)
  if (!Number.isFinite(value) || value <= 0) return ''
  const rounded = Math.round(value * 10) / 10
  if (rounded <= 0) return ''
  const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 0 }).format(rounded)
  return `${number} km`
}

function recordFromBodies(chunks, bodies) {
  if (chunks.length !== bodies.length) return null
  const legs = []
  let metres = 0
  let hasMetres = true
  let hasLegs = true
  let fallbackKm = 0
  for (let index = 0; index < chunks.length; index += 1) {
    const body = bodies[index]
    const km = Number(body?.km)
    if (!Number.isFinite(km) || km <= 0) return null
    fallbackKm += km
    const chunkMetres = Number(body?.metres)
    if (Number.isFinite(chunkMetres) && chunkMetres > 0) metres += chunkMetres
    else hasMetres = false
    const chunkLegs = Array.isArray(body?.legs) ? body.legs.map(Number) : null
    if (chunkLegs && chunkLegs.length === chunks[index].length - 1 && chunkLegs.every(value => Number.isFinite(value) && value >= 0)) {
      legs.push(...chunkLegs)
    } else {
      hasLegs = false
    }
  }
  if (chunks.length > 1 && !hasMetres) return null
  const km = hasMetres ? metres / 1000 : fallbackKm
  if (!Number.isFinite(km) || km <= 0) return null
  return { km, metres: hasMetres ? metres : null, legs: hasLegs ? legs : null }
}

export async function loadDayJourneyRecord(getDayJourney, pins, profile, meta = {}) {
  if (!Array.isArray(pins) || pins.length < 2 || typeof getDayJourney !== 'function') return null
  const cleaned = pins.filter(pin => Number.isFinite(Number(pin?.lat)) && Number.isFinite(Number(pin?.lng)))
  if (cleaned.length < 2) return null
  const mode = journeyMode(profile)
  const key = journeyCacheKey({ ...meta, pins: cleaned, profile: mode })
  const cached = readStored(key)
  if (cached && Number.isFinite(cached.km) && cached.km > 0) return cached
  if (pending.has(key)) return pending.get(key)
  const request = Promise.resolve()
    .then(async () => {
      const chunks = partitionRoutePins(cleaned)
      const bodies = []
      for (const chunk of chunks) {
        bodies.push(await getDayJourney(chunk, mode))
      }
      const record = recordFromBodies(chunks, bodies)
      if (!record) return null
      writeStored(key, record)
      return record
    })
    .catch(() => null)
  pending.set(key, request)
  try {
    return await request
  } finally {
    pending.delete(key)
  }
}

export async function loadDayJourney(getDayJourney, pins, profile, meta = {}) {
  const record = await loadDayJourneyRecord(getDayJourney, pins, profile, meta)
  return record?.km ?? null
}
