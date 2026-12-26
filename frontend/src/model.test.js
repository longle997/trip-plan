import test from 'node:test'
import assert from 'node:assert/strict'
import { addDate, asPin, confirmedPin, dayPinState, dayRouteChips, directionsUrl, formatDate, formatMoney, hotelPin, hotelTally, mapUrl, mergePolledTrip, newTrip, parseMapsPin, parseTripRoute, pinMapUrl, plusCodeIn, readPlacePin, rebaseTrip, removeSection, restoreSection, roleFor } from './model.js'

test('view links are separate from owner and editor permissions', () => {
  const trip = newTrip({ title: 'Kyoto', userId: 'owner', mode: 'hourly', date: '2026-12-04' })
  trip.members.push('editor')
  assert.equal(roleFor(trip, null, trip.shareKey), 'viewer')
  assert.equal(roleFor(trip, 'stranger', trip.shareKey), 'viewer')
  assert.equal(roleFor(trip, 'editor', ''), 'editor')
  assert.equal(roleFor(trip, 'owner', ''), 'owner')
  assert.equal(roleFor(trip, null, 'revoked'), null)
  assert.equal(trip.days[0].date, '2026-12-04')
  assert.equal(trip.days[0].activities.length, 0)
})

test('hotel tally recognizes positive ties and ignores deleted options', () => {
  const hotels = [{ id: 'a' }, { id: 'b' }]
  assert.deepEqual(hotelTally(hotels, {}), { counts: { a: 0, b: 0 }, highest: 0, tied: false })
  assert.deepEqual(hotelTally(hotels, { one: 'a', two: 'b', three: 'deleted' }), {
    counts: { a: 1, b: 1 }, highest: 1, tied: true,
  })
})

test('links stay on the app origin and Maps links allow only supported HTTPS destinations', () => {
  const origin = 'https://trip.example'
  assert.deepEqual(parseTripRoute('/#/trip/sample-trip?k=good', origin), { id: 'sample-trip', key: 'good' })
  assert.equal(parseTripRoute('https://other.example/#/trip/sample-trip?k=good', origin), null)
  assert.equal(parseTripRoute('#/trip/../../bad', origin), null)
  assert.equal(mapUrl('Place', 'javascript:alert(1)'), 'https://www.google.com/maps/search/?api=1&query=Place')
  assert.equal(mapUrl('Tokyo'), 'https://www.google.com/maps/search/?api=1&query=Tokyo')
  assert.equal(
    mapUrl('Tokyo', 'https://www.google.com/maps/dir/?api=1&origin=1,2&destination=3,4'),
    'https://www.google.com/maps/search/?api=1&query=Tokyo',
  )
  assert.equal(
    mapUrl('Shibuya', 'https://maps.google.com/?q=35.658,139.7016'),
    'https://www.google.com/maps/search/?api=1&query=Shibuya',
  )
  assert.equal(mapUrl('', 'https://maps.google.com/?q=35.658,139.7016'), 'https://maps.google.com/?q=35.658,139.7016')
  assert.equal(
    mapUrl('Shibuya', 'https://www.google.com/maps/search/?api=1&query=35.658,139.7016'),
    'https://www.google.com/maps/search/?api=1&query=Shibuya',
  )
  assert.equal(pinMapUrl(35.658, 139.7016), 'https://www.google.com/maps/search/?api=1&query=35.658,139.7016')
  assert.equal(
    pinMapUrl(35.658, 139.7016, 'Shibuya'),
    'https://www.google.com/maps/search/?api=1&query=Shibuya',
  )
  assert.equal(pinMapUrl(undefined, undefined, 'Shibuya'), 'https://www.google.com/maps/search/?api=1&query=Shibuya')
  const cafe = pinMapUrl(
    35.7099582,
    139.5070495,
    'Cafe, 武蔵野の道, Sakuracho 3, Sakuracho, Koganei, Tokyo, 184-0005, Nhật Bản',
  )
  assert.equal(
    cafe,
    'https://www.google.com/maps/search/?api=1&query=Sakuracho%203%2C%20Sakuracho%2C%20Koganei%2C%20Tokyo%2C%20184-0005%2C%20Japan',
  )
  assert.doesNotMatch(cafe, /query=Cafe/)
  assert.doesNotMatch(cafe, /35\.7099582,139\.5070495/)
  assert.equal(
    pinMapUrl(11.9416, 108.4383, 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam'),
    'https://www.google.com/maps/search/?api=1&query=Th%C3%A9%20Villa%2C%20%C4%90%C3%A0%20L%E1%BA%A1t%2C%20L%C3%A2m%20%C4%90%E1%BB%93ng%2C%20Vietnam',
  )
})

test('confirmed pins come from coords or Maps URLs, never leftover labels', () => {
  assert.deepEqual(asPin(11.9416, 108.4383, 'Thé Villa'), {
    lat: 11.9416, lng: 108.4383, name: 'Thé Villa', map: pinMapUrl(11.9416, 108.4383, 'Thé Villa'),
  })
  assert.match(asPin(11.9416, 108.4383, 'Thé Villa').map, /query=Th%C3%A9%20Villa/)
  assert.doesNotMatch(asPin(11.9416, 108.4383, 'Thé Villa').map, /query=11\.9416,108\.4383/)
  assert.equal(confirmedPin({ location: 'Thé Villa' }), null)
  assert.equal(confirmedPin({ location: '', lat: 11.94, lng: 108.44 }), null)
  assert.equal(parseMapsPin('https://www.google.com/maps/@11.9416,108.4383,17z').lat, 11.9416)
  assert.equal(parseMapsPin('https://maps.google.com/?q=11.9416,108.4383').lng, 108.4383)
  assert.equal(plusCodeIn('VCM9+H4 Đà Lạt'), 'VCM9+H4')
  const form = { get: key => ({ location: 'Thé Villa', lat: '11.9416', lng: '108.4383', map: pinMapUrl(11.9416, 108.4383) }[key]) }
  assert.equal(readPlacePin(form).name, 'Thé Villa')
  const labelOnly = { get: key => ({ location: 'Thé Villa', lat: '', lng: '', map: '' }[key]) }
  assert.equal(readPlacePin(labelOnly).lat, null)
})

test('day route chips are going hotel→activities and return last activity→hotel', () => {
  const hotel = { location: 'Hotel', lat: 11.94, lng: 108.44 }
  const activity = (n) => ({ location: `Stop ${n}`, lat: 11.94 + n * 0.01, lng: 108.44 })
  const two = dayPinState({ activities: [{ location: 'Stop 1', lat: 11.95, lng: 108.44 }, { location: 'Stop 2', lat: 11.96, lng: 108.44 }] }, [hotel])
  assert.equal(two.pins.length, 4)
  assert.equal(two.hotelPinned, true)
  const chips = dayRouteChips(two.pins, { hotelPinned: true, dayNumber: 3 })
  assert.equal(chips.length, 2)
  assert.equal(chips[0].label, 'Lộ trình đi')
  assert.equal(chips[1].label, 'Lộ trình về')
  assert.match(chips[0].href, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/)
  assert.match(chips[0].href, /origin=11\.94,108\.44/)
  assert.match(chips[0].href, /destination=11\.96,108\.44/)
  assert.match(chips[0].href, /waypoints=11\.95,108\.44/)
  assert.match(chips[1].href, /origin=11\.96,108\.44/)
  assert.match(chips[1].href, /destination=11\.94,108\.44/)
  assert.doesNotMatch(chips[1].href, /waypoints=/)
  assert.deepEqual(dayRouteChips(two.pins.slice(0, 1), { hotelPinned: true, dayNumber: 1 }), [])
  const hotelOnly = dayPinState({ activities: [{ location: 'text only' }] }, [hotel])
  assert.equal(hotelOnly.pins.length, 2)
  assert.deepEqual(dayRouteChips(hotelOnly.pins, { hotelPinned: true }), [])
  const many = dayPinState({ activities: Array.from({ length: 10 }, (_, i) => activity(i + 1)) }, [hotel])
  assert.equal(many.pins.length, 12)
  const split = dayRouteChips(many.pins, { hotelPinned: true, dayNumber: 1 })
  assert.equal(split.length, 2)
  assert.equal(split[0].label, 'Lộ trình đi')
  assert.equal(split[1].label, 'Lộ trình về')
  assert.match(split[0].href, /origin=11\.94,108\.44/)
  assert.match(split[1].href, /destination=11\.94,108\.44/)
  const noHotel = dayPinState({ activities: [activity(1), { location: 'text only' }] }, [])
  assert.equal(noHotel.pins.length, 1)
  assert.deepEqual(dayRouteChips(noHotel.pins, { hotelPinned: false }), [])
  const pair = dayPinState({ activities: [{ location: 'Stop 1', lat: 11.95, lng: 108.44 }, { location: 'Stop 2', lat: 11.96, lng: 108.44 }] }, [])
  const noHotelChips = dayRouteChips(pair.pins, { hotelPinned: false })
  assert.equal(noHotelChips.length, 2)
  assert.match(noHotelChips[0].href, /origin=11\.95,108\.44/)
  assert.match(noHotelChips[0].href, /destination=11\.96,108\.44/)
  assert.match(noHotelChips[1].href, /origin=11\.96,108\.44/)
  assert.match(noHotelChips[1].href, /destination=11\.95,108\.44/)
  assert.equal(directionsUrl(asPin(1, 2, 'A'), asPin(3, 4, 'B'), [asPin(5, 6, 'C')]), 'https://www.google.com/maps/dir/?api=1&origin=1,2&destination=3,4&travelmode=driving&waypoints=5,6')
})

test('hotel pin prefers lat/lng and skips an unpinned first hotel', () => {
  assert.equal(hotelPin([{ location: '43/12 Vạn Hạnh, Đà Lạt' }]), null)
  assert.deepEqual(
    hotelPin([{ location: '', lat: 11.94, lng: 108.44, name: "Kem's House" }]),
    asPin(11.94, 108.44, "Kem's House"),
  )
  const skipped = dayPinState(
    { activities: [{ location: 'Thác Datanla', lat: 11.90, lng: 108.45 }] },
    [{ location: '43/12 Vạn Hạnh, Đà Lạt' }, { location: 'Hotel', lat: 11.94, lng: 108.44 }],
  )
  assert.equal(skipped.hotelPinned, true)
  assert.equal(skipped.pins.length, 3)
  assert.equal(skipped.pins[0].lat, 11.94)
  assert.equal(skipped.pins[1].lat, 11.90)
  assert.equal(skipped.pins[2].lat, 11.94)
  const resolved = asPin(11.943, 108.441, "Kem's House")
  const geocoded = dayPinState(
    { activities: [{ location: 'Thác Datanla', lat: 11.90, lng: 108.45 }] },
    [{ location: '43/12 Vạn Hạnh, Đà Lạt' }],
    resolved,
  )
  assert.equal(geocoded.pins[0], resolved)
  assert.equal(geocoded.pins.at(-1), resolved)
  const chips = dayRouteChips(geocoded.pins, { hotelPinned: true })
  assert.equal(chips.length, 2)
  assert.match(chips[0].href, /origin=11\.943,108\.441/)
  assert.match(chips[0].href, /destination=11\.9,108\.45/)
  assert.match(chips[1].href, /origin=11\.9,108\.45/)
  assert.match(chips[1].href, /destination=11\.943,108\.441/)
})

test('Vietnamese amounts use whole VND and trip days handle month boundaries', () => {
  assert.match(formatMoney(150000), /150\.000\s*₫/)
  assert.equal(addDate('2026-12-31', 1), '2027-01-01')
  assert.equal(addDate('', 1), '')
})

test('unsupported dates do not crash rendering or overflow the date control', () => {
  assert.equal(formatDate('10000-01-01'), '—')
  assert.equal(addDate('9999-12-31', 1), '')
})

test('retry reapplies edited values while keeping a collaborator’s other changes', () => {
  const before = { revision: 1, people: [{ id: 'a', name: 'Lena', phone: '' }] }
  const draft = { ...before, people: [{ id: 'a', name: 'Lena Park', phone: '' }] }
  const latest = { revision: 2, people: [{ id: 'a', name: 'Lena', phone: '123' }, { id: 'b', name: 'Sam' }] }
  assert.deepEqual(rebaseTrip(before, draft, latest), {
    revision: 2, people: [{ id: 'a', name: 'Lena Park', phone: '123' }, { id: 'b', name: 'Sam' }],
  })
  assert.throws(() => rebaseTrip(before, draft, { revision: 2, people: [] }), /đã bị xóa/)
})

test('moving an activity rejects a concurrent edit or move to avoid losing data', () => {
  const before = { days: [
    { id: 'd1', activities: [{ id: 'a', name: 'Old' }] },
    { id: 'd2', activities: [] },
    { id: 'd3', activities: [] },
  ] }
  const draft = { days: [
    { id: 'd1', activities: [] },
    { id: 'd2', activities: [{ id: 'a', name: 'Old' }] },
    { id: 'd3', activities: [] },
  ] }
  const concurrentEdit = { days: [
    { id: 'd1', activities: [{ id: 'a', name: 'New' }] },
    { id: 'd2', activities: [] },
    { id: 'd3', activities: [] },
  ] }
  const concurrentMove = { days: [
    { id: 'd1', activities: [] },
    { id: 'd2', activities: [] },
    { id: 'd3', activities: [{ id: 'a', name: 'Old' }] },
  ] }
  assert.throws(() => rebaseTrip(before, draft, concurrentEdit), /hoạt động/i)
  assert.throws(() => rebaseTrip(before, draft, concurrentMove), /hoạt động/i)
  assert.deepEqual(rebaseTrip(before, draft, before), draft)
})

test('removing and restoring a built-in section resets only its contents', () => {
  const original = { sectionOrder: ['itinerary', 'people', 'hotel'], people: [{ id: 'a' }], hotels: [{ id: 'h' }], votes: { one: 'h' }, columns: { hotel: [{ id: 'c' }], people: [] }, customSections: [] }
  const removed = removeSection(original, 'hotel')
  assert.deepEqual(removed.hotels, [])
  assert.deepEqual(removed.votes, {})
  assert.deepEqual(removed.people, original.people)
  assert.equal(removed.columns.hotel, undefined)
  assert.deepEqual(removed.sectionOrder, ['itinerary', 'people'])
  const restored = restoreSection(removed, 'hotel')
  assert.deepEqual(restored.sectionOrder, ['itinerary', 'people', 'hotel'])
  assert.deepEqual(restored.hotels, [])
  assert.throws(() => removeSection(original, 'itinerary'))
  const favourite = newTrip({ title: 'Đà Lạt', userId: 'owner', mode: 'parts' })
  assert.deepEqual(favourite.sectionOrder, ['itinerary', 'people', 'expenses', 'hotel', 'transit', 'favourite'])
  favourite.checkIns = [{ id: 'c', place: 'Langbiang', fee: '' }]
  favourite.foodPlaces = [{ id: 'f', name: 'Tư Béo', location: '', priceText: '150k', hours: '', eaten: false, photos: [{ id: 'p' }] }]
  const cleared = removeSection(favourite, 'favourite')
  assert.deepEqual(cleared.checkIns, [])
  assert.deepEqual(cleared.foodPlaces, [])
  assert.equal(cleared.sectionOrder.includes('favourite'), false)
  const back = restoreSection(cleared, 'favourite')
  assert.equal(back.sectionOrder.at(-1), 'favourite')
  assert.deepEqual(back.checkIns, [])
  const edited = { ...favourite, foodPlaces: [{ ...favourite.foodPlaces[0], priceText: '200k' }] }
  assert.throws(() => rebaseTrip(favourite, edited, cleared), /bị xóa/i)
  assert.throws(() => rebaseTrip(favourite, cleared, edited), /thay đổi/i)
})

test('concurrent section edits cannot hide or recreate deleted section content', () => {
  const base = { sectionOrder: ['itinerary', 'people'], people: [], customSections: [] }
  const mine = { ...base, sectionOrder: [...base.sectionOrder, 'mine'], customSections: [{ id: 'mine', rows: [] }] }
  const theirs = { ...base, sectionOrder: [...base.sectionOrder, 'theirs'], customSections: [{ id: 'theirs', rows: [] }] }
  assert.throws(() => rebaseTrip(base, mine, theirs), /mục/i)
  const draft = { ...base, people: [{ id: 'p1', name: 'Lena' }] }
  const removed = { ...base, sectionOrder: ['itinerary'] }
  assert.throws(() => rebaseTrip(base, draft, removed), /mục/i)
  const concurrentPerson = { ...base, people: [{ id: 'p2', name: 'Mina' }] }
  assert.throws(() => rebaseTrip(base, removed, concurrentPerson), /mục/i)
  const custom = { sectionOrder: ['itinerary', 'custom'], columns: {}, customSections: [{ id: 'custom', rows: [{ id: 'a' }] }] }
  const deletedCustom = { ...custom, sectionOrder: ['itinerary'], customSections: [] }
  const changedCustom = { ...custom, customSections: [{ id: 'custom', rows: [{ id: 'a' }, { id: 'b' }] }] }
  assert.throws(() => rebaseTrip(custom, deletedCustom, changedCustom), /mục/i)
})

test('a stale draft cannot overwrite a different concurrent edit to the same field', () => {
  const before = { revision: 1, title: 'Before', days: [{ id: 'day', activities: [{ id: 'activity', name: 'Before', note: '' }] }] }
  const draft = { ...before, title: 'Mine', days: [{ id: 'day', activities: [{ id: 'activity', name: 'Mine', note: '' }] }] }
  const changedTitle = { ...before, revision: 2, title: 'Theirs' }
  const changedActivity = { ...before, revision: 2, days: [{ id: 'day', activities: [{ id: 'activity', name: 'Theirs', note: '' }] }] }
  assert.throws(() => rebaseTrip(before, draft, changedTitle), /thay đổi/i)
  assert.throws(() => rebaseTrip(before, draft, changedActivity), /thay đổi/i)
  const sameEdit = { ...before, revision: 2, title: 'Mine' }
  assert.equal(rebaseTrip(before, draft, sameEdit).title, 'Mine')
})

test('deleting a row or property rejects a concurrent edit instead of dropping it', () => {
  const before = { people: [{ id: 'person', name: 'Before' }], note: 'Before' }
  const deletingRow = { ...before, people: [] }
  const updatedRow = { ...before, people: [{ id: 'person', name: 'Theirs' }] }
  assert.throws(() => rebaseTrip(before, deletingRow, updatedRow), /thay đổi/i)
  const deletingNote = { people: before.people }
  assert.throws(() => rebaseTrip(before, deletingNote, { ...before, note: 'Theirs' }), /thay đổi/i)
})


test('an older poll cannot replace a newer rotation even when the share key is omitted', () => {
  const current = { identity: 'trip-a', role: 'owner', trip: { revision: 4, shareKey: 'new-key' } }
  const stale = { role: 'owner', trip: { revision: 3 } }
  assert.equal(mergePolledTrip(current, stale, 'trip-a'), current)
  const newer = { role: 'owner', trip: { revision: 5 } }
  assert.deepEqual(mergePolledTrip(current, newer, 'trip-a'), { ...newer, trip: { ...newer.trip, shareKey: 'new-key' }, identity: 'trip-a' })
  assert.deepEqual(mergePolledTrip(current, stale, 'trip-b'), { ...stale, identity: 'trip-b' })
})

test('owner polling preserves a one-time share key only for the same owner and identity', () => {
  const previous = { identity: 'trip-a', role: 'owner', trip: { revision: 4, shareKey: 'one-time' } }
  const equal = { role: 'owner', trip: { revision: 4, title: 'Same' } }
  const newer = { role: 'owner', trip: { revision: 5, title: 'Updated' } }
  assert.equal(mergePolledTrip(previous, equal, 'trip-a').trip.shareKey, 'one-time')
  assert.equal(mergePolledTrip(previous, newer, 'trip-a').trip.shareKey, 'one-time')
  assert.equal(mergePolledTrip(previous, { role: 'viewer', trip: { revision: 5 } }, 'trip-a').trip.shareKey, undefined)
  const downgraded = mergePolledTrip(previous, { role: 'viewer', trip: { revision: 3 } }, 'trip-a')
  assert.equal(downgraded.role, 'viewer')
  assert.equal(downgraded.trip.shareKey, undefined)
  assert.equal(mergePolledTrip(previous, newer, 'trip-b').trip.shareKey, undefined)
  assert.equal(mergePolledTrip(previous, { role: 'owner', trip: { revision: 5, shareKey: null } }, 'trip-a').trip.shareKey, null)
  assert.equal(mergePolledTrip(previous, { role: 'owner', trip: { revision: 5, shareKey: 'replacement' } }, 'trip-a').trip.shareKey, 'replacement')
})
