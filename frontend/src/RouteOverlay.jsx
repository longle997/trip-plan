import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icons.jsx'
import { formatKm } from './journey.js'
import { journeyDistanceKm, journeyLabel, routeUrlParts } from './dayRoute.js'

const MOBILE_QUERY = '(max-width: 1024px)'

function isMobile() {
  return typeof window !== 'undefined' && window.matchMedia?.(MOBILE_QUERY).matches
}

function stopLabel(pin) {
  return String(pin?.name || '').trim() || 'Điểm'
}

function RouteTrack({ pins }) {
  const stops = Array.isArray(pins) ? pins.filter(Boolean) : []
  if (stops.length < 2) return null
  const last = stops.length - 1
  return (
    <div className="route-card-path">
      <span className="route-track" style={{ '--stops': stops.length }} aria-hidden="true">
        <span className="route-track-line" />
        {stops.map((_, index) => (
          <span
            key={index}
            className={`route-stop-dot ${index === 0 ? 'is-start' : index === last ? 'is-end' : 'is-mid'}`}
          />
        ))}
      </span>
      <span className="route-stop-names">
        {stops.map((pin, index) => (
          <span key={index} className={index === 0 || index === last ? 'is-end' : 'is-mid'}>
            {stopLabel(pin)}
          </span>
        ))}
      </span>
    </div>
  )
}

function JourneyRouteCard({ label, pins, part }) {
  const href = part?.href
  if (!href) return null
  const stops = part?.stops || pins
  return (
    <a className="route-card" href={href} target="_blank" rel="noreferrer">
      <span className="route-card-head">
        <strong>{label}</strong>
        <span className="route-card-go" aria-hidden="true"><Icon name="arrow" /></span>
      </span>
      <RouteTrack pins={stops} />
    </a>
  )
}

export function RouteOverlay({ dayRoute, dayLabel, tripTitle, km, legs, onClose, overlayId }) {
  const dialogRef = useRef(null)
  const titleId = useId()
  const [selectedId, setSelectedId] = useState(dayRoute.journeys[0]?.id)
  const [partIndex, setPartIndex] = useState(0)
  const selected = dayRoute.journeys.find(journey => journey.id === selectedId) || dayRoute.journeys[0]
  const outboundParts = selected ? routeUrlParts(selected.outbound) : []
  const returnParts = selected ? routeUrlParts(selected.returning) : []
  const activePart = outboundParts[Math.min(partIndex, Math.max(0, outboundParts.length - 1))] || outboundParts[0]
  const journeyKm = journeyDistanceKm(selected, legs) ?? (dayRoute.journeys.length === 1 ? km : null)
  const journeyKmLabel = formatKm(journeyKm)
  const manyJourneys = dayRoute.journeys.length > 1
  const useSelect = dayRoute.journeys.length >= 4
  const eyebrow = [tripTitle, dayLabel].filter(Boolean).join(' · ')

  useEffect(() => {
    if (!dayRoute.journeys.some(journey => journey.id === selectedId)) {
      setSelectedId(dayRoute.journeys[0]?.id)
    }
  }, [dayRoute, selectedId])

  useEffect(() => {
    setPartIndex(0)
  }, [selected?.id])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined
    try {
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal()
    } catch {
      /* SSR / already open */
    }
    dialog.querySelector('.icon-close')?.focus({ preventScroll: true })
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || !isMobile()) return undefined
    const previously = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previously }
  }, [])

  function keepFocusInside(event) {
    if (event.key !== 'Tab') return
    const controls = [...event.currentTarget.querySelectorAll('button, a[href], select')]
      .filter(control => !control.matches(':disabled, [tabindex="-1"]') && control.getClientRects().length)
    const first = controls[0]
    const last = controls.at(-1)
    if (!first) {
      event.preventDefault()
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <dialog
      ref={dialogRef}
      id={overlayId}
      className="route-overlay-dialog"
      aria-labelledby={titleId}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onClose()
          return
        }
        keepFocusInside(event)
      }}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="route-overlay">
        <div className="route-overlay-head">
          <div className="route-overlay-titles">
            {eyebrow && <p className="route-overlay-kicker">{eyebrow}</p>}
            <h2 id={titleId}>Lộ trình trong ngày</h2>
          </div>
          <button type="button" className="icon-close" aria-label="Đóng" onClick={onClose}><Icon name="close" /></button>
        </div>
        {manyJourneys && (
          useSelect ? (
            <label className="route-journey-select">
              <span className="visually-hidden">Chọn chặng</span>
              <select value={selected.id} onChange={event => setSelectedId(event.target.value)}>
                {dayRoute.journeys.map(journey => (
                  <option key={journey.id} value={journey.id}>{journeyLabel(journey)}</option>
                ))}
              </select>
            </label>
          ) : (
            <div className="route-journey-tabs" role="tablist" aria-label="Chọn chặng">
              {dayRoute.journeys.map(journey => (
                <button
                  key={journey.id}
                  type="button"
                  role="tab"
                  aria-selected={journey.id === selected.id}
                  className={journey.id === selected.id ? 'active' : ''}
                  onClick={() => setSelectedId(journey.id)}
                >
                  {journeyLabel(journey)}
                </button>
              ))}
            </div>
          )
        )}
        {journeyKmLabel && (
          <p className="route-distance" role="status">
            <span className="route-distance-icon" aria-hidden="true"><Icon name="route" /></span>
            <span className="route-distance-label">Quãng đường chặng</span>
            <strong>{journeyKmLabel}</strong>
          </p>
        )}
        {dayRoute.skippedActivityCount > 0 && (
          <p className="route-pinned-note">Chỉ gồm địa điểm đã ghim</p>
        )}
        {outboundParts.length > 1 && (
          <div className="route-part-tabs" role="tablist" aria-label="Phần lộ trình đi">
            {outboundParts.map(part => (
              <button
                key={part.label}
                type="button"
                role="tab"
                aria-selected={part.index === activePart.index}
                className={part.index === activePart.index ? 'active' : ''}
                onClick={() => setPartIndex(part.index)}
              >
                {part.label}
              </button>
            ))}
          </div>
        )}
        <div className="route-cards">
          <JourneyRouteCard
            label="Lộ trình đi"
            pins={activePart?.stops || selected.outbound}
            part={activePart}
          />
          <JourneyRouteCard label="Lộ trình về" pins={selected.returning} part={returnParts[0]} />
        </div>
      </div>
    </dialog>
  )
}

export function DayRouteTools({
  dayRoute,
  dayIndex,
  km,
  legs,
  className,
  dayLabel,
  tripTitle,
  open,
  onOpenChange,
}) {
  const triggerRef = useRef(null)
  const overlayId = useId()
  if (!dayRoute?.journeys?.length) return null
  const dayNumber = dayIndex + 1
  return (
    <div className={['day-route-tools', className].filter(Boolean).join(' ')}>
      <button
        ref={triggerRef}
        type="button"
        className="map-link route-chip route-open"
        aria-expanded={Boolean(open)}
        aria-controls={open ? overlayId : undefined}
        aria-haspopup="dialog"
        aria-label={`Xem lộ trình ngày ${dayNumber}`}
        onClick={() => onOpenChange?.(!open)}
      >
        <Icon name="route" /> Xem lộ trình
      </button>
      <div className="day-route-meter">
        <JourneyChip dayIndex={dayIndex} km={km} />
      </div>
      {open && (
        <RouteOverlay
          overlayId={overlayId}
          dayRoute={dayRoute}
          dayLabel={dayLabel}
          tripTitle={tripTitle}
          km={km}
          legs={legs}
          onClose={() => {
            onOpenChange?.(false)
            triggerRef.current?.focus()
          }}
        />
      )}
    </div>
  )
}

export function JourneyChip({ dayIndex, km, className }) {
  const label = formatKm(km)
  if (!label) return null
  const dayNumber = dayIndex + 1
  return (
    <p
      className={['journey-chip', className].filter(Boolean).join(' ')}
      role="status"
      aria-label={`Tổng quãng đường ngày ${dayNumber}: ${label}`}
    >
      Tổng {label}
    </p>
  )
}
