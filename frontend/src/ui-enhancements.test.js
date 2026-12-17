import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('trip navigation stays compact and retains the labeled trip options menu', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: SectionNav, SectionMore } = await server.ssrLoadModule('/src/SectionNav.jsx')
    const nav = renderToStaticMarkup(React.createElement(SectionNav, { trip: { customSections: [] }, selected: 'itinerary', select() {} }))
    assert.doesNotMatch(nav, /Cuộn để xem thêm mục/)
    const menu = renderToStaticMarkup(React.createElement(SectionMore, { mobileActions: [{ label: 'Nhập Excel', onClick() {} }] }))
    assert.match(menu, /Tùy chọn chuyến đi/)
    assert.match(menu, /Nhập Excel/)
  } finally { await server.close() }
})

test('trip hero shows the original mountain header without a color overlay', async () => {
  const css = await readFile(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.trip-hero[\s\S]{0,400}url\('\.\/assets\/mountain-header\.png'\)/)
  assert.doesNotMatch(css, /\.trip-hero[^{]*\{[^}]*linear-gradient/)
})

test('phone add actions stick above the section tabs', async () => {
  const css = await readFile(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.sticky-add[\s\S]{0,200}position:\s*fixed/)
  assert.match(css, /bottom:\s*calc\(64px \+ env\(safe-area-inset-bottom\)\)/)
})

test('add forms group fields, mark required and optional, and keep current submit labels', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { ActivityForm } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const html = renderToStaticMarkup(React.createElement(ActivityForm, {
      days: [{ id: 'd', date: '2026-12-30', activities: [] }],
      dayId: 'd',
      columns: [],
      hourly: false,
      onSave() {},
      close() {},
    }))
    assert.match(html, /KHI NÀO/)
    assert.match(html, /Ở ĐÂU/)
    assert.match(html, /LÀM GÌ/)
    assert.match(html, /field-required/)
    assert.match(html, /tuỳ chọn/)
    assert.match(html, /Thêm hoạt động/)
    assert.doesNotMatch(html, /Thêm điểm dừng/)
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const source = await readFile(new URL('./Sections.jsx', import.meta.url), 'utf8')
    assert.match(source, /title: 'AI'/)
    assert.match(source, /title: 'GÌ'/)
    assert.match(source, /title: 'CHỨNG TỪ'/)
    assert.match(source, /title: 'XE GÌ'/)
    assert.match(source, /title="LIÊN HỆ"/)
    assert.match(source, /Chọn ảnh/)
    const hotel = renderToStaticMarkup(React.createElement(Sections, { sectionId: 'hotel', trip: { hotels: [], columns: {} }, editable: true, busy: false, modal: {} }))
    assert.match(hotel, /Thêm khách sạn/)
  } finally { await server.close() }
})

test('form sheets rise in 240ms ease-out', async () => {
  const css = await readFile(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /@keyframes sheet-rise/)
  assert.match(css, /animation:\s*sheet-rise 240ms ease-out/)
})

test('new rows wash mint for 800ms and primary press scales 0.98 in 80ms', async () => {
  const css = await readFile(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(css, /background-color: #EAF2EC/)
  assert.match(css, /animation: motion-highlight 800ms ease-out/)
  assert.match(css, /transform: scale\(0\.98\)/)
  assert.match(css, /transform 80ms ease-out/)
  assert.match(css, /prefers-reduced-motion: no-preference/)
})
