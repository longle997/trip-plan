const selectionByTrip = new Map()

export function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export function tripTimeZone(trip) {
  const value = String(trip?.timeZone || '').trim()
  return value || null
}

export function effectiveTripTimeZone(trip) {
  return tripTimeZone(trip) || deviceTimeZone()
}

export function isoDateInTimeZone(timeZone, now = new Date()) {
  if (!timeZone) return localIsoDate(now)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function localIsoDate(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function todayIsoInTripZone(trip, now = new Date()) {
  return isoDateInTimeZone(effectiveTripTimeZone(trip), now)
}

export function tripDayIncludesToday(days, trip, now = new Date()) {
  if (!days?.length) return false
  const today = todayIsoInTripZone(trip, now)
  return days.some(day => day.date === today)
}

export function isHomNayDay(dayDate, days, trip, now = new Date()) {
  if (!dayDate || !tripDayIncludesToday(days, trip, now)) return false
  return dayDate === todayIsoInTripZone(trip, now)
}

export function msUntilNextMidnightInTimeZone(timeZone, now = new Date()) {
  const zone = timeZone || deviceTimeZone()
  const today = isoDateInTimeZone(zone, now)
  let hi = now.getTime() + 86_400_000
  if (isoDateInTimeZone(zone, new Date(hi)) === today) hi += 86_400_000
  let lo = now.getTime()
  while (hi - lo > 1000) {
    const mid = (lo + hi) / 2
    if (isoDateInTimeZone(zone, new Date(mid)) === today) lo = mid
    else hi = mid
  }
  return Math.max(0, hi - now.getTime() + 50)
}

export function rememberSelectedDay(tripId, dayId) {
  if (tripId) selectionByTrip.set(tripId, dayId)
}

export function forgetSelectedDay(tripId) {
  if (tripId) selectionByTrip.delete(tripId)
}

export function resetSelectedDays() {
  selectionByTrip.clear()
}

export function localClock(now = new Date()) {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

export function isPastActivity(dayDate, time, now = new Date()) {
  if (!dayDate) return false
  const today = localIsoDate(now)
  if (dayDate > today) return false
  if (dayDate < today) return true
  if (!time) return false
  return time < localClock(now)
}

export function initialSelectedDayId(days, { today = localIsoDate(), tripId } = {}) {
  if (!days?.length) return 'all'
  const remembered = tripId ? selectionByTrip.get(tripId) : undefined
  if (remembered === 'all') return 'all'
  if (remembered && days.some(day => day.id === remembered)) return remembered
  return days.find(day => day.date === today)?.id || days[0].id
}