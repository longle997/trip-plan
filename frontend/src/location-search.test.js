import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

const src = dirname(fileURLToPath(import.meta.url))

function findElement(node, predicate) {
  if (!node || typeof node !== 'object') return null
  if (predicate(node)) return node
  for (const child of React.Children.toArray(node.props?.children)) {
    const found = findElement(child, predicate)
    if (found) return found
  }
  return null
}

test('shared picker copy, min length, debounce, and label-only fields', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: PlacePicker, PLACE_COPY, SEARCH_DEBOUNCE_MS, SEARCH_MIN_LENGTH } = await server.ssrLoadModule('/src/PlacePicker.jsx')
    assert.equal(SEARCH_MIN_LENGTH, 4)
    assert.equal(SEARCH_DEBOUNCE_MS, 500)
    assert.equal(PLACE_COPY.placeholder, 'Tìm địa điểm hoặc nhập địa chỉ')
    const pins = renderToStaticMarkup(React.createElement(PlacePicker, { defaultValue: 'Thé Villa', defaultLat: 11.94, defaultLng: 108.44 }))
    assert.match(pins, /name="lat"/)
    assert.match(pins, /Tìm địa điểm hoặc nhập địa chỉ/)
    const labelOnly = renderToStaticMarkup(React.createElement(PlacePicker, { name: 'pickup', defaultValue: 'Bến xe', persistPin: false }))
    assert.match(labelOnly, /name="pickup"/)
    assert.doesNotMatch(labelOnly, /name="lat"/)
    assert.doesNotMatch(labelOnly, /name="map"/)
  } finally {
    await server.close()
  }
})

test('favourite, transit, rental, and custom location fields reuse PlacePicker; viewers do not', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Favourite } = await server.ssrLoadModule('/src/Favourite.jsx')
    const { default: Sections, TableSection } = await server.ssrLoadModule('/src/Sections.jsx')
    const { CustomFields } = await server.ssrLoadModule('/src/ui.jsx')
    let dialog
    const modal = { open: (_title, content) => { dialog = content }, close() {} }
    const trip = { title: 'Đà Lạt', checkIns: [], foodPlaces: [], days: [], transit: [], rentalVehicles: [], columns: {}, people: [] }
    const favouriteSrc = readFileSync(join(src, 'Favourite.jsx'), 'utf8')
    assert.match(favouriteSrc, /<PlacePicker/)
    assert.match(favouriteSrc, /persistPin=\{false\}/)
    const viewer = renderToStaticMarkup(React.createElement(Favourite, { trip: { ...trip, checkIns: [{ id: 'c', place: 'Langbiang', location: 'Đà Lạt' }] }, editable: false, busy: false, save() {}, modal: { open() {} } }))
    assert.doesNotMatch(viewer, /place-picker/)
    assert.doesNotMatch(viewer, /Tìm địa điểm hoặc nhập địa chỉ/)

    const transitTree = TableSection({ trip, sectionId: 'transit', editable: true, busy: false, modal, save() {} })
    findElement(transitTree, node => node.type?.name === 'SectionHeading').props.onAdd()
    const transit = renderToStaticMarkup(dialog)
    assert.match(transit, /name="pickup"/)
    assert.match(transit, /place-picker/)
    assert.doesNotMatch(transit, /name="lat"/)

    const rentalTree = TableSection({ trip, sectionId: 'rentalVehicles', editable: true, busy: false, modal, save() {} })
    findElement(rentalTree, node => node.type?.name === 'SectionHeading').props.onAdd()
    const rental = renderToStaticMarkup(dialog)
    assert.match(rental, /place-picker/)
    assert.match(rental, /name="location"/)

    const custom = renderToStaticMarkup(React.createElement(CustomFields, {
      columns: [{ id: 'spot', name: 'Địa điểm riêng', type: 'location' }],
      values: {},
      city: 'Đà Lạt',
    }))
    assert.match(custom, /name="column-spot"/)
    assert.match(custom, /place-picker/)

    const hotel = Sections({ trip: { ...trip, hotels: [], votes: {} }, sectionId: 'hotel', editable: false, busy: false, modal: {}, save() {} })
    const hotelView = renderToStaticMarkup(React.createElement(hotel.type, hotel.props))
    assert.doesNotMatch(hotelView, /place-picker/)
  } finally {
    await server.close()
  }
})

test('excel import and frontend bundles never call Google Maps Platform or expose VIETMAP keys', () => {
  const files = [
    'excelImport.js', 'service.js', 'PlacePicker.jsx', 'Favourite.jsx', 'Sections.jsx', 'ui.jsx', 'model.js',
  ].map(name => readFileSync(join(src, name), 'utf8')).join('\n')
  const example = readFileSync(join(src, '../.env.example'), 'utf8')
  assert.doesNotMatch(files, /GOOGLE_MAPS_API_KEY|places\.googleapis|maps\.googleapis|VITE_VIETMAP|VIETMAP_API_KEY/)
  assert.doesNotMatch(example, /VIETMAP|GOOGLE_MAPS/)
  const excel = readFileSync(join(src, 'excelImport.js'), 'utf8')
  assert.doesNotMatch(excel, /searchPlaces|resolvePlace|vietmap|\/places/i)
})
