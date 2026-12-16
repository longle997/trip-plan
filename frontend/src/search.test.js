import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatMoney } from './model.js'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expenseSearchTexts, favouriteSearchTexts, filterByQuery, SectionSearch, suggestionValues, textMatches } from './search.js'

const lunch = { name: 'Ăn trưa', notes: 'Mang theo voucher', payer: 'Long', amount: 60000, date: '2026-12-30' }
const taxi = { name: 'Taxi', notes: '', payer: 'Nhi', amount: 25000, date: '' }

test('empty query returns all items', () => {
  const rows = [lunch, taxi]
  assert.deepEqual(filterByQuery(rows, '', expenseSearchTexts), rows)
  assert.deepEqual(filterByQuery(rows, '   ', expenseSearchTexts), rows)
  assert.equal(textMatches('Ăn trưa', ''), true)
})

test('matches listed expense fields case-insensitively and excludes others', () => {
  const rows = [lunch, taxi]
  assert.deepEqual(filterByQuery(rows, 'ăn', expenseSearchTexts), [lunch])
  assert.deepEqual(filterByQuery(rows, 'VOUCHER', expenseSearchTexts), [lunch])
  assert.deepEqual(filterByQuery(rows, 'nhi', expenseSearchTexts), [taxi])
  assert.deepEqual(filterByQuery(rows, '2026-12-30', expenseSearchTexts), [lunch])
  assert.deepEqual(filterByQuery(rows, 'không có', expenseSearchTexts), [])
})

test('amount matches raw and formatted VND text', () => {
  assert.deepEqual(filterByQuery([lunch, taxi], '60000', expenseSearchTexts), [lunch])
  assert.deepEqual(filterByQuery([lunch, taxi], formatMoney(60000), expenseSearchTexts), [lunch])
})

test('favourite texts use place or name with location', () => {
  const checkIn = { place: 'Langbiang', location: 'Lạc Dương' }
  const food = { name: 'Tư Béo', location: 'Hai Bà Trưng' }
  assert.deepEqual(filterByQuery([checkIn], 'lạc', row => favouriteSearchTexts(row, true)), [checkIn])
  assert.deepEqual(filterByQuery([food], 'béo', row => favouriteSearchTexts(row, false)), [food])
  assert.deepEqual(filterByQuery([food], 'Langbiang', row => favouriteSearchTexts(row, false)), [])
})

test('suggestions are unique, non-empty, and locale-sorted', () => {
  const rows = [lunch, { ...lunch, notes: '' }, taxi]
  const values = suggestionValues(rows, expenseSearchTexts)
  assert.deepEqual([...values].sort((a, b) => a.localeCompare(b, 'vi')), values)
  assert.equal(values.filter(value => value === 'Ăn trưa').length, 1)
  assert.ok(!values.includes(''))
  assert.ok(values.includes('Taxi'))
  assert.ok(values.includes('Long'))
})

test('search datalist is empty until the query has text', () => {
  const values = ['Taxi', 'Ăn trưa']
  const empty = renderToStaticMarkup(createElement(SectionSearch, {
    id: 'q', value: '', onChange() {}, suggestions: values, placeholder: 'Tìm khoản chi',
  }))
  assert.doesNotMatch(empty, /list="/)
  assert.doesNotMatch(empty, /<option/)
  const typed = renderToStaticMarkup(createElement(SectionSearch, {
    id: 'q', value: 'ta', onChange() {}, suggestions: values, placeholder: 'Tìm khoản chi',
  }))
  assert.match(typed, /list="q-list"/)
  assert.match(typed, /<option value="Taxi"/)
  assert.match(typed, /<option value="Ăn trưa"/)
})
