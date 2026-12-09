import test from 'node:test'
import assert from 'node:assert/strict'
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
