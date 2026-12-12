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
