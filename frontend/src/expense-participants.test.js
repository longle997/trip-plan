import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('expense participant names appear in a desktop column and mobile details', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const people = [{ id: 'a', name: 'Long' }, { id: 'b', name: 'Nhi' }, { id: 'c', name: 'An' }]
    const trip = { people, expenses: [{ id: 'e', name: 'Ăn trưa', amount: 60, payer: 'Long', date: '', notes: '', values: {} }], columns: {},
      settlement: { people, expenses: { e: { mode: 'selected', participantIds: ['a', 'b', 'c'] } }, deposits: [], version: 1 } }
    const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'expenses', editable: false, busy: false, modal: {} }))
    assert.match(html, /<th[^>]*>.*Người tham gia.*<\/th>/)
    assert.match(html, /class="expense-participants"[\s\S]*aria-label="Xem người tham gia: Long, Nhi"[\s\S]*Long, Nhi[\s\S]*An/)
    assert.doesNotMatch(html, /\+1/)
    const mobile = html.match(/<details class="mobile-card-details">[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(mobile, /<dt>Người tham gia<\/dt><dd>Long, Nhi, An<\/dd>/)
    assert.doesNotMatch(html, /3 người tham gia/)
  } finally { await server.close() }
})

test('participant names follow current members for all, and retain archived members for a selection', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { expenseParticipantNames } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { people: [{ id: 'a', name: 'Long' }], settlement: { people: [{ id: 'a', name: 'Long cũ' }, { id: 'b', name: 'Nhi' }], expenses: { e: { mode: 'selected', participantIds: ['a', 'b', 'missing'] } } } }
    assert.deepEqual(expenseParticipantNames(trip, 'e'), ['Long', 'Nhi', 'Không rõ thành viên'])
    assert.deepEqual(expenseParticipantNames(trip, 'other'), ['Long'])
    assert.deepEqual(expenseParticipantNames({ people: [] }, 'other'), [])
  } finally { await server.close() }
})
