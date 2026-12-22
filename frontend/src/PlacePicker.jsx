import { useEffect, useId, useRef, useState } from 'react'
import Icon from './Icons.jsx'
import { asPin, parseMapsPin, plusCodeIn, readPlacePin } from './model.js'
import { searchPlaces as defaultSearchPlaces } from './service.js'

const HINT = '5 gợi ý theo tên chuyến. Bỏ qua = lưu chữ, không ghim.'

export function shouldSearchPlaces({ query, touched, locked }) {
  if (locked || !touched) return false
  return String(query || '').trim().length >= 2
}

function suggestionKey(item, index) {
  return `${item.lat},${item.lng},${index}`
}

function suggestionParts(name) {
  const parts = String(name || '').split(',').map(part => part.trim()).filter(Boolean)
  return { title: parts[0] || name, detail: parts.slice(1).join(', ') }
}

export default function PlacePicker({
  defaultValue = '',
  defaultMap = '',
  defaultLat = '',
  defaultLng = '',
  city = '',
  required = false,
  searchPlaces = defaultSearchPlaces,
}) {
  const listId = useId()
  const inputRef = useRef(null)
  const requestId = useRef(0)
  const initial = readPlacePin({
    get: key => ({ location: defaultValue, map: defaultMap, lat: defaultLat, lng: defaultLng }[key]),
  })
  const [query, setQuery] = useState(defaultValue || '')
  const [pin, setPin] = useState(initial.lat != null ? initial : null)
  const [matches, setMatches] = useState([])
  const [open, setOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  const lockedPick = useRef(false)

  function closeList() {
    setMatches([])
    setOpen(false)
  }

  function applyPin(next, label) {
    const confirmed = next ? asPin(next.lat, next.lng, label || next.name || query) : null
    setPin(confirmed)
    if (confirmed?.name) setQuery(confirmed.name)
  }

  function invalidateLookups() {
    requestId.current += 1
  }

  useEffect(() => {
    if (!shouldSearchPlaces({ query, touched, locked: lockedPick.current })) {
      invalidateLookups()
      if (lockedPick.current || query.trim().length < 2) closeList()
      return undefined
    }
    const text = query.trim()
    const parsed = parseMapsPin(text)
    if (parsed) {
      applyPin(parsed, parsed.name || text)
      closeList()
      return undefined
    }
    const plus = plusCodeIn(text)
    const lookup = plus || text
    const id = ++requestId.current
    const timer = window.setTimeout(() => {
      Promise.resolve(searchPlaces(lookup, city)).then(rows => {
        if (id !== requestId.current) return
        const next = Array.isArray(rows) ? rows.slice(0, 5) : []
        setMatches(next)
        setOpen(next.length > 0)
      }).catch(() => {
        if (id !== requestId.current) return
        closeList()
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [query, city, searchPlaces, touched])

  function choose(item) {
    lockedPick.current = true
    invalidateLookups()
    applyPin(item, item.name)
    closeList()
  }

  function onChange(value) {
    lockedPick.current = false
    setTouched(true)
    setQuery(value)
    const parsed = parseMapsPin(value)
    if (parsed) {
      setPin({ ...parsed, name: parsed.name || value.trim() })
      return
    }
    if (pin && value.trim() !== pin.name) setPin(null)
  }

  return (
    <div className="place-picker">
      <input
        ref={inputRef}
        name="location"
        value={query}
        required={required}
        maxLength={160}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open ? 'true' : 'false'}
        aria-controls={open ? listId : undefined}
        onChange={event => onChange(event.target.value)}
        onFocus={() => { if (!lockedPick.current && matches.length) setOpen(true) }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
      />
      <input type="hidden" name="lat" value={pin?.lat ?? ''} />
      <input type="hidden" name="lng" value={pin?.lng ?? ''} />
      <input type="hidden" name="map" value={pin?.map ?? ''} />
      {open && matches.length > 0 && (
        <ul id={listId} className="place-picker-suggestions" role="listbox">
          {matches.map((item, index) => {
            const parts = suggestionParts(item.name)
            return (
            <li key={suggestionKey(item, index)} role="option">
              <button
                type="button"
                onMouseDown={event => event.preventDefault()}
                onClick={() => choose(item)}
              >
                <Icon name="pin" />
                <span>
                  <strong className="place-picker-title">{parts.title}</strong>
                  {parts.detail ? <span className="place-picker-detail">{parts.detail}</span> : null}
                </span>
              </button>
            </li>
            )
          })}
        </ul>
      )}
      <p className="field-help">{HINT}</p>
    </div>
  )
}
