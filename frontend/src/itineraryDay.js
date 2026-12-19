const selectionByTrip = new Map()

export function localIsoDate(now = new Date()) {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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
