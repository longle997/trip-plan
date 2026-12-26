import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

test('place lookup stays off until the user types, and off after a locked pick', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { shouldSearchPlaces } = await server.ssrLoadModule('/src/PlacePicker.jsx')
    assert.equal(shouldSearchPlaces({ query: 'sakura house', touched: false, locked: false }), false)
    assert.equal(shouldSearchPlaces({ query: 'abc', touched: true, locked: false }), false)
    assert.equal(shouldSearchPlaces({ query: 'sakura house', touched: true, locked: false, composing: true }), false)
    assert.equal(shouldSearchPlaces({ query: 'sakura house', touched: true, locked: false }), true)
    assert.equal(shouldSearchPlaces({ query: 'SAKURA HOUSE, Shinjuku', touched: true, locked: true }), false)
  } finally {
    await server.close()
  }
})
