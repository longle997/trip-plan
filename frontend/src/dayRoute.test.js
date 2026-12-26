import test from 'node:test'
import assert from 'node:assert/strict'
import { asPin } from './model.js'
import {
  MAPS_MAX_STOPS,
  SAME_LOCATION_METERS,
  deriveDayRoute,
  journeyDistanceKm,
  journeyLabel,
  metersBetween,
  placeShortName,
  routeSummary,
  routeUrlParts,
  sameLocation,
} from './dayRoute.js'

const H = asPin(11.94, 108.44, 'Hotel')
const A = asPin(11.95, 108.44, 'A')
const B = asPin(11.96, 108.44, 'B')
const C = asPin(11.97, 108.44, 'C')
const D = asPin(11.98, 108.44, 'D')
const E = asPin(11.99, 108.44, 'E')
const F = asPin(12.00, 108.44, 'F')

function offset(pin, northM, eastM, name = pin.name) {
  const lat = pin.lat + northM / 111320
  const lng = pin.lng + eastM / (111320 * Math.cos(pin.lat * Math.PI / 180))
  return asPin(lat, lng, name)
}

function act(pin, extra = {}) {
  if (!pin) return { location: extra.location || 'unpinned', ...extra }
  return { location: pin.name, lat: pin.lat, lng: pin.lng, ...extra }
}

function route(activities, hotel = H) {
  return deriveDayRoute({ activities }, hotel ? [hotel] : [], hotel || null)
}

function coords(pins) {
  return pins.map(pin => [pin.lat, pin.lng, pin.name])
}

test('AC-01 two hotel returns create two journeys and H-A-B-H-C-D-H', () => {
  const day = route([act(A), act(B), act(H), act(C), act(D), act(H)])
  assert.equal(day.journeys.length, 2)
  assert.deepEqual(coords(day.journeys[0].outbound), coords([H, A, B]))
  assert.deepEqual(coords(day.journeys[0].returning), coords([B, H]))
  assert.deepEqual(coords(day.journeys[1].outbound), coords([H, C, D]))
  assert.deepEqual(coords(day.journeys[1].returning), coords([D, H]))
  assert.deepEqual(coords(day.canonicalPins), coords([H, A, B, H, C, D, H]))
  assert.equal(day.anchorType, 'hotel')
})

test('AC-02 leading trailing and repeated H do not create empty journeys', () => {
  assert.equal(route([]).journeys.length, 0)
  assert.equal(route([act(H)]).journeys.length, 0)
  assert.equal(route([act(H), act(H)]).journeys.length, 0)
  const skips = route([act(H), act(A), act(H), act(H), act(B)])
  assert.equal(skips.journeys.length, 2)
  assert.deepEqual(coords(skips.canonicalPins), coords([H, A, H, B, H]))
})

test('AC-03 explicit hotel visit closes a journey and later stops start another', () => {
  const day = route([act(A), act(H), act(B)])
  assert.equal(day.journeys.length, 2)
  assert.deepEqual(coords(day.journeys[0].outbound), coords([H, A]))
  assert.deepEqual(coords(day.journeys[1].outbound), coords([H, B]))
})

test('AC-04 final journey without trailing hotel still returns to H', () => {
  const day = route([act(A), act(B)])
  assert.equal(day.journeys.length, 1)
  assert.deepEqual(coords(day.journeys[0].outbound), coords([H, A, B]))
  assert.deepEqual(coords(day.journeys[0].returning), coords([B, H]))
  assert.deepEqual(coords(day.canonicalPins), coords([H, A, B, H]))
})

test('AC-05 consecutive duplicates collapse and non-consecutive revisits stay', () => {
  const collapsed = route([act(A), act(A), act(B)])
  assert.deepEqual(coords(collapsed.journeys[0].outbound), coords([H, A, B]))
  const revisit = route([act(A), act(B), act(A)])
  assert.deepEqual(coords(revisit.journeys[0].outbound), coords([H, A, B, A]))
  assert.deepEqual(coords(revisit.canonicalPins), coords([H, A, B, A, H]))
})

test('AC-06 coordinate matching covers threshold, invalid pins and same-name distant stops', () => {
  const inside = offset(H, 0, SAME_LOCATION_METERS - 1, 'Near hotel')
  const boundary = offset(H, 0, SAME_LOCATION_METERS, 'On threshold')
  const outside = offset(H, 0, SAME_LOCATION_METERS + 1, 'Just outside')
  assert.equal(sameLocation(H, inside), true)
  assert.equal(sameLocation(H, boundary), true)
  assert.equal(sameLocation(H, outside), false)
  assert.ok(metersBetween(H, outside) > SAME_LOCATION_METERS)
  const matched = route([act(inside), act(A)])
  assert.equal(matched.journeys.length, 1)
  assert.equal(matched.journeys[0].stops.length, 1)
  assert.equal(matched.journeys[0].stops[0].name, 'A')
  const invalid = route([
    { location: 'bad', lat: 91, lng: 0 },
    { location: 'missing' },
    act(A),
    act(B),
  ])
  assert.equal(invalid.skippedActivityCount, 2)
  assert.deepEqual(coords(invalid.journeys[0].outbound), coords([H, A, B]))
  const sameName = asPin(12.1, 108.5, 'A')
  const kept = route([act(A), { location: 'A', lat: sameName.lat, lng: sameName.lng }])
  assert.equal(kept.journeys[0].stops.length, 2)
})

test('AC-07 hotel-only and no-pin days have no journeys', () => {
  assert.equal(route([]).canonicalPins.length, 0)
  assert.equal(route([act(H), act(H)]).canonicalPins.length, 0)
  assert.equal(route([{ location: 'text only' }]).journeys.length, 0)
})

test('AC-08 unpinned hotel-titled activity does not split and is unchanged', () => {
  const rest = { id: 'rest', name: 'Về khách sạn nghỉ ngơi', location: 'Về khách sạn nghỉ ngơi', note: 'keep' }
  const day = route([act(A), rest, act(B)])
  assert.equal(day.journeys.length, 1)
  assert.deepEqual(coords(day.journeys[0].outbound), coords([H, A, B]))
  assert.equal(day.skippedActivityCount, 1)
  assert.equal(rest.location, 'Về khách sạn nghỉ ngơi')
  assert.equal(rest.note, 'keep')
})

test('AC-09 no-hotel fallback follows section 4.2 and does not split on F', () => {
  assert.equal(route([], null).journeys.length, 0)
  assert.equal(route([act(A)], null).journeys.length, 0)
  assert.equal(route([act(A), act(A)], null).journeys.length, 0)
  const ab = route([act(A), act(B)], null)
  assert.equal(ab.anchorType, 'first-activity')
  assert.deepEqual(coords(ab.journeys[0].outbound), coords([A, B]))
  assert.deepEqual(coords(ab.journeys[0].returning), coords([B, A]))
  assert.deepEqual(coords(ab.canonicalPins), coords([A, B, A]))
  const abc = route([act(A), act(B), act(C)], null)
  assert.deepEqual(coords(abc.journeys[0].outbound), coords([A, B, C]))
  assert.deepEqual(coords(abc.journeys[0].returning), coords([C, A]))
  const aba = route([act(A), act(B), act(A)], null)
  assert.equal(aba.journeys.length, 1)
  assert.deepEqual(coords(aba.journeys[0].outbound), coords([A, B]))
  assert.deepEqual(coords(aba.canonicalPins), coords([A, B, A]))
  const long = route([act(A), act(B), act(A), act(C), act(A)], null)
  assert.deepEqual(coords(long.journeys[0].outbound), coords([A, B, A, C]))
  assert.deepEqual(coords(long.canonicalPins), coords([A, B, A, C, A]))
  const skipped = route([act(A), { location: 'gap' }, act(B)], null)
  assert.deepEqual(coords(skipped.canonicalPins), coords([A, B, A]))
  assert.equal(journeyLabel(ab.journeys[0]), 'Chặng 1')
  assert.doesNotMatch(routeSummary(ab.journeys[0].outbound), /Khách sạn/)
})

test('overlay place labels keep the Nominatim name and drop the street', () => {
  assert.equal(placeShortName({ name: 'Shibuya Crossing, 2-chōme Dogenzaka, Shibuya City, Tokyo 150-0043, Japan' }), 'Shibuya Crossing')
  assert.equal(placeShortName({ name: 'Asakusa, Tokyo' }), 'Asakusa')
  assert.equal(placeShortName({ name: '  Harajuku  ' }), 'Harajuku')
  assert.equal(placeShortName({ name: '' }), 'Điểm')
  assert.equal(placeShortName(null), 'Điểm')
  assert.equal(
    routeSummary([
      asPin(35.71, 139.79, 'Sensō-ji, 2-chōme-3-1 Asakusa, Taito City, Tokyo 111-0032, Japan'),
      asPin(35.66, 139.70, 'Shibuya Crossing, 2-chōme Dogenzaka, Shibuya City, Tokyo 150-0043, Japan'),
    ]),
    'Sensō-ji → Shibuya Crossing',
  )
})

test('AC-10 stored hotel wins over a temporary pin argument', () => {
  const stored = asPin(11.941, 108.438, "Kem's House")
  const temp = asPin(11.943, 108.441, 'Geocoded')
  const hotels = [{ location: "Kem's House", lat: stored.lat, lng: stored.lng, name: "Kem's House" }]
  const fromStored = deriveDayRoute({ activities: [act(A)] }, hotels)
  assert.equal(fromStored.anchor.lat, stored.lat)
  const fromTemp = deriveDayRoute({ activities: [act(A)] }, [{ location: '43/12 Vạn Hạnh, Đà Lạt' }], temp)
  assert.equal(fromTemp.anchor.lat, temp.lat)
  const failed = deriveDayRoute({ activities: [act(A), act(B)] }, [{ location: 'Đà Lạt' }], null)
  assert.equal(failed.anchorType, 'first-activity')
  assert.equal(failed.journeys.length, 1)
})

test('AC-11 saved activity order is used even if times are reversed', () => {
  const day = route([act(B, { time: '18:00' }), act(A, { time: '09:00' })])
  assert.deepEqual(coords(day.journeys[0].stops), coords([B, A]))
  assert.equal(day.journeys[0].startTime, '18:00')
  assert.equal(journeyLabel(day.journeys[0]), 'Chặng 1 · 18:00')
})

test('AC-12 pin or sequence changes update canonical pins and journey ids', () => {
  const first = route([act(A), act(B)])
  const moved = route([act(A), { location: 'B', lat: 12.2, lng: 108.5 }])
  const extra = route([act(A), act(H), act(B)])
  assert.notEqual(first.journeys[0].id, extra.journeys[0].id)
  assert.notDeepEqual(coords(first.canonicalPins), coords(moved.canonicalPins))
  assert.equal(extra.journeys.length, 2)
})

test('AC-13 consumer Maps URLs keep driving coords and skip return waypoints', () => {
  const day = route([act(A), act(B)])
  const outbound = routeUrlParts(day.journeys[0].outbound)
  const back = routeUrlParts(day.journeys[0].returning)
  assert.equal(outbound.length, 1)
  assert.match(outbound[0].href, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/)
  assert.match(outbound[0].href, /origin=11\.94,108\.44/)
  assert.match(outbound[0].href, /destination=11\.96,108\.44/)
  assert.match(outbound[0].href, /waypoints=11\.95,108\.44/)
  assert.match(outbound[0].href, /travelmode=driving/)
  assert.doesNotMatch(outbound[0].href, /key=|googleapis/)
  assert.match(back[0].href, /origin=11\.96,108\.44/)
  assert.match(back[0].href, /destination=11\.94,108\.44/)
  assert.doesNotMatch(back[0].href, /waypoints=/)
})

test('AC-14 outbound parts split after 5 pins and share the boundary', () => {
  const five = [H, A, B, C, D]
  assert.equal(five.length, MAPS_MAX_STOPS)
  const exact = routeUrlParts(five)
  assert.equal(exact.length, 1)
  assert.equal(exact[0].label, '')
  assert.match(exact[0].href, /destination=11\.98,108\.44/)
  assert.match(exact[0].href, /waypoints=11\.95,108\.44\|11\.96,108\.44\|11\.97,108\.44/)
  assert.doesNotMatch(exact[0].href, /waypoints=.*11\.98/)
  const long = routeUrlParts([H, A, B, C, D, E, F])
  assert.equal(long.length, 2)
  assert.equal(long[0].label, 'Phần 1/2')
  assert.equal(long[1].label, 'Phần 2/2')
  assert.match(long[0].href, /origin=11\.94,108\.44/)
  assert.match(long[0].href, /destination=11\.98,108\.44/)
  assert.match(long[1].href, /origin=11\.98,108\.44/)
  assert.match(long[1].href, /destination=12,108\.44/)
  assert.match(long[1].href, /waypoints=11\.99,108\.44/)
  const joined = [...long[0].stops, ...long[1].stops.slice(1)]
  assert.deepEqual(coords(joined), coords([H, A, B, C, D, E, F]))
})

test('journey distances use complete consecutive legs only', () => {
  const day = route([act(A), act(B), act(H), act(C)])
  const legs = [10, 20, 30, 40, 50]
  assert.equal(day.journeys[0].canonicalStart, 0)
  assert.equal(day.journeys[0].canonicalEnd, 3)
  assert.equal(journeyDistanceKm(day.journeys[0], legs), 0.06)
  assert.equal(journeyDistanceKm(day.journeys[1], legs), 0.09)
  assert.equal(journeyDistanceKm(day.journeys[0], [10, 20]), null)
  assert.equal(journeyDistanceKm(day.journeys[0], null), null)
})
