const dateFormatter = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const moneyFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

export const newId = () => crypto.randomUUID()
export const formatMoney = amount => moneyFormatter.format(amount)
export const standardSectionIds = ['itinerary', 'people', 'expenses', 'hotel', 'transit', 'favourite']

export function removeSection(trip, id) {
  if (id === 'itinerary') throw new Error('Lịch trình là mục chính của chuyến đi.')
  if (trip.settlement && (id === 'people' || id === 'expenses')) throw new Error('Không thể xóa mục này khi chuyến đi có dữ liệu quyết toán. Hãy giữ lại lịch sử thành viên và chi phí.')
  const { [id]: removed, ...columns } = trip.columns
  const changes = {}
  if (id === 'hotel') {
    changes.hotels = []
    changes.votes = {}
  } else if (id === 'favourite') {
    changes.checkIns = []
    changes.foodPlaces = []
  } else if (['people', 'expenses', 'transit'].includes(id)) {
    changes[id] = []
    if (id === 'transit') {
      changes.rentalVehicles = []
      delete columns.rentalVehicles
    }
  }
  return {
    ...trip, ...changes, columns,
    sectionOrder: (trip.sectionOrder || standardSectionIds).filter(section => section !== id),
    customSections: trip.customSections.filter(section => section.id !== id),
  }
}

export function restoreSection(trip, id) {
  const order = trip.sectionOrder || standardSectionIds
  return order.includes(id) ? trip : { ...trip, sectionOrder: [...order, id] }
}

function dateValue(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return null
  const value = new Date(`${date}T00:00:00Z`)
  return Number.isFinite(value.valueOf()) && value.toISOString().slice(0, 10) === date ? value : null
}

export function formatDate(date) {
  const value = dateValue(date)
  return value ? dateFormatter.format(value) : '—'
}

export function addDate(date, days) {
  const value = dateValue(date)
  if (!value) return ''
  value.setUTCDate(value.getUTCDate() + days)
  return value.getUTCFullYear() >= 1 && value.getUTCFullYear() <= 9999 ? value.toISOString().slice(0, 10) : ''
}

const COORD_PAIR = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/
const PLUS_CODE = /\b([2-9CFGHJMPQRVWX]{4,8}\+[2-9CFGHJMPQRVWX]{2,3})\b/i
const CJK_ONLY = /^[\u3000-\u9FFF\u3040-\u30FF\uFF00-\uFFEF\uAC00-\uD7AF\s·・]+$/
const GENERIC_AMENITY = new Set([
  'cafe', 'café', 'coffee', 'coffee shop', 'restaurant', 'hotel', 'hostel', 'motel',
  'bar', 'pub', 'bakery', 'parking', 'park', 'shop', 'store', 'supermarket',
  'convenience', 'convenience store', 'bank', 'atm', 'school', 'hospital', 'clinic',
  'pharmacy', 'station', 'bus stop', 'toilet', 'restroom', 'bench', 'kiosk',
  'museum', 'library', 'church', 'temple', 'shrine', 'garden', 'playground',
  'gym', 'spa', 'market', 'mall', 'fast food', 'food court', 'guest house', 'guesthouse',
])
const COUNTRY_ALIASES = [
  [/\bNhật Bản\b/gi, 'Japan'],
  [/\bViệt Nam\b/gi, 'Vietnam'],
  [/\bHàn Quốc\b/gi, 'South Korea'],
  [/\bTrung Quốc\b/gi, 'China'],
  [/\bThái Lan\b/gi, 'Thailand'],
  [/\bĐài Loan\b/gi, 'Taiwan'],
  [/\bHồng Kông\b/gi, 'Hong Kong'],
]

function mapsSearchQuery(name) {
  let label = String(name || '').trim()
  if (!label || COORD_PAIR.test(label)) return ''
  for (const [pattern, english] of COUNTRY_ALIASES) label = label.replace(pattern, english)
  const parts = label.split(',').map(part => part.trim()).filter(Boolean)
  if (parts.length >= 2 && GENERIC_AMENITY.has(parts[0].toLowerCase())) parts.shift()
  const geocodable = parts.filter(part => !CJK_ONLY.test(part))
  return (geocodable.length ? geocodable : parts).join(', ')
}

function allowedMapsUrl(storedUrl) {
  try {
    const url = new URL(storedUrl)
    const googleMaps = ['maps.google.com', 'maps.app.goo.gl'].includes(url.hostname)
      || (['google.com', 'www.google.com', 'www.google.com.vn', 'goo.gl'].includes(url.hostname)
        && /^\/maps(?:\/|$)/.test(url.pathname))
    return googleMaps && url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

export function pinMapUrl(lat, lng, name = '') {
  const query = mapsSearchQuery(name)
  if (query) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  const latitude = Number(lat)
  const longitude = Number(lng)
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
  }
  return ''
}

export function mapUrl(location, storedUrl) {
  const named = mapsSearchQuery(location)
  if (named) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(named)}`
  const stored = storedUrl ? allowedMapsUrl(storedUrl) : ''
  if (stored) return stored
  const pair = COORD_PAIR.exec(String(location || '').trim())
  return pair ? pinMapUrl(pair[1], pair[2]) : ''
}

export function asPin(lat, lng, name = '') {
  if (lat === '' || lng === '' || lat == null || lng == null) return null
  const latitude = Number(lat)
  const longitude = Number(lng)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null
  const label = String(name || '').trim()
  return { lat: latitude, lng: longitude, name: label, map: pinMapUrl(latitude, longitude, label) }
}

export function plusCodeIn(value) {
  const match = PLUS_CODE.exec(String(value || ''))
  return match ? match[1].toUpperCase() : ''
}

export function parseMapsPin(value) {
  const text = String(value || '').trim()
  if (!text) return null
  const direct = COORD_PAIR.exec(text)
  if (direct) return asPin(direct[1], direct[2], text)
  try {
    const url = new URL(text)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url.href)
    if (at) return asPin(at[1], at[2])
    for (const key of ['q', 'query', 'origin', 'destination']) {
      const raw = url.searchParams.get(key)
      if (!raw) continue
      let decoded = raw
      try { decoded = decodeURIComponent(raw.replace(/\+/g, ' ')) } catch { /* keep raw */ }
      const pair = COORD_PAIR.exec(decoded.trim())
      if (pair) return asPin(pair[1], pair[2])
    }
  } catch {
    return null
  }
  return null
}

export function confirmedPin(row) {
  if (!row) return null
  const name = String(row.location || '').trim()
  if (!name) return null
  const fromCoords = asPin(row.lat, row.lng, name)
  if (fromCoords) {
    const stored = row.map ? mapUrl(name, row.map) : ''
    return { ...fromCoords, map: stored || fromCoords.map }
  }
  const parsed = parseMapsPin(row.map)
  return parsed ? { ...parsed, name, map: mapUrl(name, row.map) || parsed.map } : null
}

export function readPlacePin(data, previous = {}) {
  const location = String(data?.get?.('location') ?? '').trim()
  const latRaw = data?.get?.('lat')
  const lngRaw = data?.get?.('lng')
  const mapRaw = data?.get?.('map')
  if (latRaw == null && lngRaw == null && mapRaw == null) {
    return confirmedPin({ ...previous, location }) || { lat: null, lng: null, map: '', name: location }
  }
  const fromForm = confirmedPin({ location, lat: latRaw, lng: lngRaw, map: mapRaw })
  if (fromForm) return fromForm
  const parsed = parseMapsPin(location) || parseMapsPin(mapRaw)
  if (parsed) return { ...parsed, name: location || parsed.name }
  return { lat: null, lng: null, map: '', name: location }
}

export function hotelPin(hotels) {
  for (const hotel of hotels || []) {
    const name = String(hotel?.location || hotel?.name || '').trim()
    const fromCoords = asPin(hotel?.lat, hotel?.lng, name)
    if (fromCoords) return fromCoords
    const parsed = parseMapsPin(hotel?.map)
    if (parsed) return { ...parsed, name: name || parsed.name, map: mapUrl(name, hotel.map) || parsed.map }
  }
  return null
}

export function dayPinState(day, hotels, resolvedHotel) {
  const hotel = resolvedHotel !== undefined ? resolvedHotel : hotelPin(hotels)
  const activities = (day?.activities || []).map(confirmedPin).filter(Boolean)
  return {
    pins: hotel ? [hotel, ...activities, hotel] : activities,
    hotelPinned: Boolean(hotel),
  }
}

export function directionsUrl(origin, destination, waypoints = []) {
  if (!origin || !destination) return ''
  const point = pin => `${pin.lat},${pin.lng}`
  const parts = ['api=1', `origin=${point(origin)}`, `destination=${point(destination)}`, 'travelmode=driving']
  const stops = (waypoints || []).filter(Boolean).slice(0, 9)
  if (stops.length) parts.push(`waypoints=${stops.map(point).join('|')}`)
  return `https://www.google.com/maps/dir/?${parts.join('&')}`
}

export function dayRouteChips(pins, { hotelPinned = false, dayNumber = 1 } = {}) {
  const list = Array.isArray(pins) ? pins.filter(Boolean) : []
  const n = list.length
  if (n < 2) return []
  if (n <= 9) {
    return [{
      key: 'route',
      label: 'Xem lộ trình',
      href: directionsUrl(list[0], list[n - 1], list.slice(1, -1)),
    }]
  }
  const interior = hotelPinned ? list.slice(1, -1) : list
  const maxFirst = hotelPinned ? 10 : 11
  let mid = Math.ceil(interior.length / 2)
  if (mid > maxFirst) mid = maxFirst
  if (mid < 1) mid = 1
  const firstHalf = interior.slice(0, mid)
  const secondHalf = interior.slice(mid)
  const handoff = firstHalf.at(-1)
  const outOrigin = hotelPinned ? list[0] : firstHalf[0]
  const outWaypoints = hotelPinned ? firstHalf.slice(0, -1) : firstHalf.slice(1, -1)
  const backDest = hotelPinned ? list[n - 1] : (secondHalf.at(-1) || handoff)
  const backWaypoints = hotelPinned ? secondHalf : secondHalf.slice(0, -1)
  return [
    { key: 'out', label: 'Lộ trình đi', href: directionsUrl(outOrigin, handoff, outWaypoints) },
    { key: 'back', label: 'Lộ trình về', href: directionsUrl(handoff, backDest, backWaypoints) },
  ]
}

export function newTrip({ title, mode, date = '', userId }) {
  return {
    id: newId(), title, mode, revision: 1, ownerId: userId, members: [],
    shareKey: newId(), days: [{ id: newId(), date, activities: [] }],
    people: [], expenses: [], hotels: [], votes: {}, transit: [], rentalVehicles: [], checkIns: [], foodPlaces: [], customSections: [], columns: {},
    sectionOrder: [...standardSectionIds],
  }
}

export function roleFor(trip, userId, key) {
  if (userId && trip.ownerId === userId) return 'owner'
  if (userId && trip.members.includes(userId)) return 'editor'
  return key && key === trip.shareKey ? 'viewer' : null
}

export function hotelTally(hotels, votes) {
  const counts = Object.fromEntries(hotels.map(({ id }) => [id, 0]))
  for (const id of Object.values(votes)) {
    if (Object.hasOwn(counts, id)) counts[id] += 1
  }
  const values = Object.values(counts)
  const highest = Math.max(0, ...values)
  return { counts, highest, tied: highest > 0 && values.filter(count => count === highest).length > 1 }
}

export function tripRoute(id, key = '') {
  const search = key ? `?k=${encodeURIComponent(key)}` : ''
  return `#/trip/${encodeURIComponent(id)}${search}`
}

export function parseTripRoute(input, origin = window.location.origin) {
  try {
    const url = new URL(input.trim(), origin)
    const [path, search] = url.hash.slice(1).split('?')
    const match = /^\/trip\/([a-z\d-]{1,80})$/i.exec(path)
    if (!match || url.origin !== origin) return null
    const key = new URLSearchParams(search).get('k') || ''
    return { id: match[1], key }
  } catch {
    return null
  }
}

const same = (first, second) => JSON.stringify(first) === JSON.stringify(second)
const keyedRows = rows => Array.isArray(rows) && rows.every(row => row && typeof row.id === 'string')
const fields = value => value && typeof value === 'object' && !Array.isArray(value)

export function mergePolledTrip(previous, next, identity) {
  const privilege = { viewer: 0, editor: 1, owner: 2 }
  // Fail closed on an observed downgrade, even if that response is older.
  if (previous?.identity === identity && previous.trip.revision > next.trip.revision
      && (privilege[next.role] ?? -1) >= (privilege[previous.role] ?? -1)) return previous
  const preserveShareKey = previous?.identity === identity && previous.role === 'owner' && next.role === 'owner'
    && previous.trip.shareKey && !Object.hasOwn(next.trip, 'shareKey')
  return { ...next, trip: preserveShareKey ? { ...next.trip, shareKey: previous.trip.shareKey } : next.trip, identity }
}

export function rebaseTrip(base, draft, latest) {
  if (same(base, draft) || same(draft, latest)) return latest
  if (Array.isArray(base?.sectionOrder) && Array.isArray(draft?.sectionOrder) && Array.isArray(latest?.sectionOrder)) {
    const changedOrder = !same(base.sectionOrder, draft.sectionOrder)
    if (changedOrder && !same(base.sectionOrder, latest.sectionOrder)) {
      throw new Error('Các mục đã thay đổi. Đóng biểu mẫu và kiểm tra lại danh sách mục.')
    }
    const sectionData = { people: 'people', expenses: 'expenses', hotel: 'hotels', transit: 'transit', favourite: 'checkIns' }
    for (const [id, field] of Object.entries(sectionData)) {
      const draftExtra = (id === 'transit' && (!same(base.rentalVehicles, draft.rentalVehicles) || !same(base.columns?.rentalVehicles, draft.columns?.rentalVehicles)))
        || (id === 'favourite' && !same(base.foodPlaces, draft.foodPlaces))
      const latestExtra = (id === 'hotel' && !same(base.votes, latest.votes))
        || (id === 'transit' && (!same(base.rentalVehicles, latest.rentalVehicles) || !same(base.columns?.rentalVehicles, latest.columns?.rentalVehicles)))
        || (id === 'favourite' && !same(base.foodPlaces, latest.foodPlaces))
      if (base.sectionOrder.includes(id) && !latest.sectionOrder.includes(id)
          && (!same(base[field], draft[field]) || !same(base.columns?.[id], draft.columns?.[id]) || draftExtra)) {
        throw new Error('Mục bạn đang sửa đã bị xóa. Đóng biểu mẫu và kiểm tra lại danh sách mục.')
      }
      if (base.sectionOrder.includes(id) && !draft.sectionOrder.includes(id)
          && (!same(base[field], latest[field]) || !same(base.columns?.[id], latest.columns?.[id]) || latestExtra)) {
        throw new Error('Nội dung mục đã thay đổi. Đóng biểu mẫu và kiểm tra lại trước khi xóa.')
      }
    }
    for (const section of base.customSections || []) {
      if (!draft.sectionOrder.includes(section.id) && base.sectionOrder.includes(section.id)) {
        const current = (latest.customSections || []).find(item => item.id === section.id)
        if (!same(section, current) || !same(base.columns?.[section.id], latest.columns?.[section.id])) {
          throw new Error('Nội dung mục đã thay đổi. Đóng biểu mẫu và kiểm tra lại trước khi xóa.')
        }
      }
    }
  }
  if (Array.isArray(base?.days) && Array.isArray(draft?.days) && Array.isArray(latest?.days)) {
    const activityMap = days => new Map(days.flatMap(day =>
      day.activities.map(activity => [activity.id, { dayId: day.id, activity }])
    ))
    const before = activityMap(base.days)
    const after = activityMap(draft.days)
    const current = activityMap(latest.days)
    for (const [id, oldEntry] of before) {
      const moved = after.get(id)
      if (moved && moved.dayId !== oldEntry.dayId && !same(current.get(id), oldEntry)) {
        throw new Error('Hoạt động đã được thay đổi bởi người khác. Đóng biểu mẫu và kiểm tra lại lịch trình.')
      }
    }
  }
  if (base === undefined && keyedRows(draft) && keyedRows(latest)) base = []
  if (base === undefined && fields(draft) && fields(latest)) base = {}
  if (keyedRows(base) && keyedRows(draft) && keyedRows(latest)) {
    const before = new Map(base.map(row => [row.id, row]))
    const after = new Map(draft.map(row => [row.id, row]))
    const current = new Map(latest.map(row => [row.id, row]))
    for (const [id, row] of after) {
      if (before.has(id) && !current.has(id) && !same(before.get(id), row)) {
        throw new Error('Mục bạn đang sửa đã bị xóa. Hãy đóng biểu mẫu để tiếp tục.')
      }
    }
    for (const [id, oldRow] of before) {
      if (!after.has(id) && current.has(id) && !same(oldRow, current.get(id))) {
        throw new Error('Mục bạn định xóa đã thay đổi. Đóng biểu mẫu và kiểm tra lại.')
      }
    }
    const rows = latest
      .filter(row => !before.has(row.id) || after.has(row.id))
      .map(row => after.has(row.id) ? rebaseTrip(before.get(row.id), after.get(row.id), row) : row)
    const merged = [...rows, ...draft.filter(row => !before.has(row.id) && !current.has(row.id))]
    const originalOrder = [...before.keys()].filter(id => after.has(id))
    const editedOrder = [...after.keys()].filter(id => before.has(id))
    if (same(originalOrder, editedOrder)) return merged
    const byId = new Map(merged.map(row => [row.id, row]))
    return [...[...after.keys()].filter(id => byId.has(id)).map(id => byId.get(id)), ...merged.filter(row => !after.has(row.id))]
  }
  if (fields(base) && fields(draft) && fields(latest)) {
    const changes = Object.keys(draft).map(key => [key, rebaseTrip(base[key], draft[key], latest[key])])
    const result = { ...latest, ...Object.fromEntries(changes) }
    for (const key of Object.keys(base)) {
      if (!Object.hasOwn(draft, key)) {
        if (Object.hasOwn(latest, key) && !same(base[key], latest[key])) {
          throw new Error('Nội dung bạn định xóa đã thay đổi. Đóng biểu mẫu và kiểm tra lại.')
        }
        delete result[key]
      }
    }
    return result
  }
  if (!same(base, latest)) {
    throw new Error('Nội dung đã thay đổi bởi người khác. Đóng biểu mẫu và kiểm tra lại.')
  }
  return draft
}
