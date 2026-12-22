export function placeSelectionKey(kind, id) {
  return `${kind}:${id}`
}

export function favouriteActivityLocation(row, isCheckIn) {
  const name = String(isCheckIn ? row.place : row.name ?? '').trim()
  const location = String(row?.location ?? '').trim()
  if (name && location) return `${name}, ${location}`
  return name || location
}

export function favouriteCountedActionLayout(countedLength) {
  if (countedLength <= 0) return 'none'
  if (countedLength === 1) return 'single'
  if (countedLength === 2) return 'pair'
  return 'overflow'
}

export function rowMapQuery(row, isCheckIn, checkInMapQuery, foodMapQuery) {
  return isCheckIn ? checkInMapQuery(row.location || row.place) : foodMapQuery(row)
}