import { useEffect, useId, useRef, useState } from 'react'
import Icon from './Icons.jsx'
import { asPin, parseMapsPin, plusCodeIn, readPlacePin } from './model.js'
import { resolvePlace as defaultResolvePlace, searchPlaces as defaultSearchPlaces } from './service.js'

export const SEARCH_MIN_LENGTH = 4
export const SEARCH_DEBOUNCE_MS = 500

export const PLACE_COPY = {
  placeholder: 'Tìm địa điểm hoặc nhập địa chỉ',
  empty: 'Không tìm thấy địa điểm phù hợp.',
  fallback: 'Tìm bằng OpenStreetMap',
  manual: 'Lưu tên địa điểm không ghim vị trí',
  unavailable: 'Tìm kiếm địa điểm tạm thời không khả dụng.',
  placeholderEn: 'Search for a place or type an address',
  emptyEn: 'No matching place found.',
  fallbackEn: 'Search with OpenStreetMap',
  manualEn: 'Save the place name without pinning it',
  unavailableEn: 'Place search is temporarily unavailable.',
}

export function shouldSearchPlaces({ query, touched, locked, composing }) {
  if (locked || !touched || composing) return false
  return String(query || '').trim().length >= SEARCH_MIN_LENGTH
}

function suggestionKey(item, index) {
  return `${item.ref || ''},${item.lat},${item.lng},${index}`
}

function suggestionParts(item) {
  const title = item?.name || ''
  const detail = item?.address && item.address !== title ? item.address : ''
  if (title || detail) return { title: title || detail, detail: title ? detail : '' }
  const parts = String(item || '').split(',').map(part => part.trim()).filter(Boolean)
  return { title: parts[0] || '', detail: parts.slice(1).join(', ') }
}

export default function PlacePicker({
  name = 'location',
  defaultValue = '',
  defaultMap = '',
  defaultLat = '',
  defaultLng = '',
  city = '',
  required = false,
  persistPin = true,
  searchPlaces = defaultSearchPlaces,
  resolvePlace = defaultResolvePlace,
}) {
  const listId = useId()
  const inputRef = useRef(null)
  const requestId = useRef(0)
  const abortRef = useRef(null)
  const lockedPick = useRef(false)
  const initial = persistPin ? readPlacePin({
    get: key => ({ location: defaultValue, map: defaultMap, lat: defaultLat, lng: defaultLng }[key]),
  }) : { lat: null, lng: null, map: '', name: defaultValue }
  const savedPin = persistPin && initial.lat != null
  const [query, setQuery] = useState(defaultValue || '')
  const [pin, setPin] = useState(savedPin ? initial : null)
  const [matches, setMatches] = useState([])
  const [open, setOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  const [composing, setComposing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [searched, setSearched] = useState(false)
  const [provider, setProvider] = useState('')
  const [forceProvider, setForceProvider] = useState('')

  function closeList() {
    setMatches([])
    setOpen(false)
  }

  function applyPin(next, label) {
    const confirmed = next ? asPin(next.lat, next.lng, label || next.name || query) : null
    if (confirmed && next?.map) confirmed.map = next.map
    setPin(persistPin ? confirmed : null)
    const nextLabel = confirmed?.name || label || next?.name
    if (nextLabel) setQuery(nextLabel)
  }

  function invalidateLookups() {
    requestId.current += 1
    abortRef.current?.abort()
    abortRef.current = null
  }

  useEffect(() => {
    if (savedPin && !touched) return undefined
    if (!shouldSearchPlaces({ query, touched, locked: lockedPick.current, composing })) {
      invalidateLookups()
      if (lockedPick.current || query.trim().length < SEARCH_MIN_LENGTH) closeList()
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
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      setLoading(true)
      Promise.resolve(searchPlaces(lookup, city, { signal: ac.signal, provider: forceProvider })).then(body => {
        if (id !== requestId.current) return
        const payload = Array.isArray(body) ? { suggestions: body, unavailable: false, provider: '' } : (body || {})
        const next = Array.isArray(payload.suggestions) ? payload.suggestions.slice(0, 5) : []
        setMatches(next)
        setUnavailable(Boolean(payload.unavailable))
        setProvider(payload.provider || forceProvider || '')
        setSearched(true)
        setOpen(true)
        setLoading(false)
      }).catch(error => {
        if (error?.name === 'AbortError' || id !== requestId.current) return
        setMatches([])
        setUnavailable(true)
        setSearched(true)
        setOpen(true)
        setLoading(false)
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      if (id === requestId.current) abortRef.current?.abort()
    }
  }, [query, city, searchPlaces, touched, composing, forceProvider, savedPin])

  async function choose(item) {
    lockedPick.current = true
    invalidateLookups()
    if (item?.ref && (item.lat == null || item.lng == null)) {
      setLoading(true)
      try {
        const details = await resolvePlace(item.ref)
        if (details?.lat != null) applyPin(details, details.name || item.name)
        else {
          setPin(null)
          setQuery(item.name || query)
        }
      } catch {
        setPin(null)
        setQuery(item.name || query)
      } finally {
        setLoading(false)
      }
    } else {
      applyPin(item, item.name)
    }
    closeList()
    setSearched(false)
  }

  function onChange(value) {
    lockedPick.current = false
    setTouched(true)
    setQuery(value)
    setSearched(false)
    const parsed = parseMapsPin(value)
    if (parsed) {
      setPin({ ...parsed, name: parsed.name || value.trim() })
      return
    }
    if (pin && value.trim() !== pin.name) setPin(null)
  }

  function useOpenStreetMap() {
    lockedPick.current = false
    setTouched(true)
    setForceProvider('nominatim')
    setSearched(false)
  }

  function saveLabelOnly() {
    lockedPick.current = true
    invalidateLookups()
    setPin(null)
    closeList()
    setSearched(false)
  }

  const showStatus = open && !loading && searched && (unavailable || matches.length === 0)
  const showFallback = showStatus && provider !== 'nominatim'

  return (
    <div className="place-picker">
      <input
        ref={inputRef}
        name={name}
        value={query}
        required={required}
        maxLength={160}
        autoComplete="off"
        placeholder={PLACE_COPY.placeholder}
        title={PLACE_COPY.placeholderEn}
        role="combobox"
        aria-autocomplete="list"
        aria-busy={loading ? 'true' : 'false'}
        aria-expanded={open ? 'true' : 'false'}
        aria-controls={open ? listId : undefined}
        onChange={event => onChange(event.target.value)}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={event => {
          setComposing(false)
          onChange(event.target.value)
        }}
        onFocus={() => { if (!lockedPick.current && !savedPin && matches.length) setOpen(true) }}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
      />
      {persistPin ? <>
        <input type="hidden" name="lat" value={pin?.lat ?? ''} />
        <input type="hidden" name="lng" value={pin?.lng ?? ''} />
        <input type="hidden" name="map" value={pin?.map ?? ''} />
      </> : null}
      {open && matches.length > 0 && (
        <ul id={listId} className="place-picker-suggestions" role="listbox">
          {matches.map((item, index) => {
            const parts = suggestionParts(item)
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
      {showStatus && (
        <p className="place-picker-status" role="status">
          {unavailable ? PLACE_COPY.unavailable : PLACE_COPY.empty}
        </p>
      )}
      {showStatus && (
        <div className="place-picker-actions">
          {showFallback && (
            <button type="button" className="button button-small" title={PLACE_COPY.fallbackEn} onMouseDown={event => event.preventDefault()} onClick={useOpenStreetMap}>
              {PLACE_COPY.fallback}
            </button>
          )}
          <button type="button" className="button button-small button-quiet" title={PLACE_COPY.manualEn} onMouseDown={event => event.preventDefault()} onClick={saveLabelOnly}>
            {PLACE_COPY.manual}
          </button>
        </div>
      )}
      <p className="field-help">{PLACE_COPY.manual}</p>
    </div>
  )
}
