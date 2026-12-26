import { confirmedPin, directionsUrl, hotelPin } from './model.js'

export const SAME_LOCATION_METERS = 20
export const MAPS_MAX_INTERMEDIATE = 3
export const MAPS_MAX_STOPS = MAPS_MAX_INTERMEDIATE + 2
export const ROUTE_MODEL_VERSION = 'mj1'

const EARTH_RADIUS_M = 6371000

export function metersBetween(a, b) {
  if (!a || !b) return Infinity
  const toRad = degrees => Number(degrees) * Math.PI / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const haversine = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(haversine)))
}

export function sameLocation(a, b, meters = SAME_LOCATION_METERS) {
  return metersBetween(a, b) <= meters
}

function pinKey(pin) {
  return `${Number(pin.lat).toFixed(6)},${Number(pin.lng).toFixed(6)}`
}

function withTime(pin, activity) {
  const time = String(activity?.time || '').trim()
  return time ? { ...pin, time } : pin
}

function normalizeStops(pins, hotel) {
  const stops = []
  for (const pin of pins) {
    const stop = hotel && sameLocation(pin, hotel) ? { ...hotel, time: pin.time } : pin
    const last = stops.at(-1)
    if (last && sameLocation(last, stop)) continue
    stops.push(stop)
  }
  return stops
}

function makeJourney(anchor, stops, number) {
  const last = stops.at(-1)
  return {
    id: `j${number}:${stops.map(pinKey).join('|')}`,
    number,
    anchor,
    stops,
    outbound: [anchor, ...stops],
    returning: last ? [last, anchor] : [],
    startTime: stops.find(stop => stop.time)?.time,
  }
}

function splitHotelJourneys(stops, hotel) {
  const journeys = []
  let working = []
  const complete = () => {
    if (!working.length) return
    journeys.push(makeJourney(hotel, working, journeys.length + 1))
    working = []
  }
  for (const stop of stops) {
    if (sameLocation(stop, hotel)) complete()
    else working.push(stop)
  }
  complete()
  return journeys
}

function fallbackJourney(stops) {
  if (stops.length < 2) return []
  const anchor = stops[0]
  let end = stops.length - 1
  while (end > 0 && sameLocation(stops[end], anchor)) end -= 1
  if (end === 0) return []
  const outbound = stops.slice(0, end + 1)
  if (!outbound.some(stop => !sameLocation(stop, anchor))) return []
  return [makeJourney(anchor, outbound.slice(1), 1)]
}

function canonicalFromJourneys(journeys) {
  const pins = []
  const ranged = journeys.map(journey => {
    const start = pins.length ? pins.length - 1 : 0
    const sequence = [...journey.outbound, journey.returning.at(-1)].filter(Boolean)
    for (const pin of sequence) {
      const last = pins.at(-1)
      if (last && sameLocation(last, pin)) continue
      pins.push(pin)
    }
    return { ...journey, canonicalStart: start, canonicalEnd: Math.max(start, pins.length - 1) }
  })
  return { journeys: ranged, canonicalPins: pins }
}

export function deriveDayRoute(day, hotels, resolvedHotel) {
  const hotel = resolvedHotel !== undefined ? resolvedHotel : hotelPin(hotels)
  const activities = Array.isArray(day?.activities) ? day.activities : []
  const skippedActivityCount = activities.filter(activity => !confirmedPin(activity)).length
  const rawPins = activities
    .map(activity => {
      const pin = confirmedPin(activity)
      return pin ? withTime(pin, activity) : null
    })
    .filter(Boolean)

  if (hotel) {
    const { journeys, canonicalPins } = canonicalFromJourneys(splitHotelJourneys(normalizeStops(rawPins, hotel), hotel))
    return {
      anchorType: 'hotel',
      anchor: hotel,
      journeys,
      canonicalPins,
      skippedActivityCount,
    }
  }

  const { journeys, canonicalPins } = canonicalFromJourneys(fallbackJourney(normalizeStops(rawPins, null)))
  return {
    anchorType: journeys.length ? 'first-activity' : 'none',
    anchor: journeys[0]?.anchor,
    journeys,
    canonicalPins,
    skippedActivityCount,
  }
}

export function routeUrlParts(stops) {
  const list = Array.isArray(stops) ? stops.filter(Boolean) : []
  if (list.length < 2) return []
  const chunks = []
  if (list.length <= MAPS_MAX_STOPS) {
    chunks.push(list)
  } else {
    let start = 0
    while (start < list.length - 1) {
      const end = Math.min(start + MAPS_MAX_STOPS - 1, list.length - 1)
      chunks.push(list.slice(start, end + 1))
      if (end >= list.length - 1) break
      start = end
    }
  }
  return chunks.map((chunk, index) => ({
    index,
    label: chunks.length > 1 ? `Phần ${index + 1}/${chunks.length}` : '',
    href: directionsUrl(chunk[0], chunk.at(-1), chunk.slice(1, -1)),
    stops: chunk,
  }))
}

export function journeyLabel(journey) {
  if (!journey) return ''
  const base = `Chặng ${journey.number}`
  return journey.startTime ? `${base} · ${journey.startTime}` : base
}

export function placeShortName(pin) {
  const raw = String(pin?.name ?? '').trim()
  if (!raw) return 'Điểm'
  const first = raw.split(',')[0].replace(/\s+/g, ' ').trim()
  return first || 'Điểm'
}

export function routeSummary(pins) {
  return (pins || []).map(pin => placeShortName(pin)).join(' → ')
}

export function journeyDistanceKm(journey, legs) {
  if (!journey || !Array.isArray(legs)) return null
  const start = journey.canonicalStart
  const end = journey.canonicalEnd
  if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) return null
  const slice = legs.slice(start, end)
  if (slice.length !== end - start) return null
  let metres = 0
  for (const value of slice) {
    const distance = Number(value)
    if (!Number.isFinite(distance) || distance < 0) return null
    metres += distance
  }
  return metres > 0 ? metres / 1000 : null
}
