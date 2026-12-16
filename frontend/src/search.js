import { createElement as h } from 'react'
import { formatDate, formatMoney } from './model.js'

export function normalizeQuery(query) {
  return String(query ?? '').trim().toLocaleLowerCase('vi')
}

export function textMatches(value, query) {
  const needle = normalizeQuery(query)
  if (!needle) return true
  return String(value ?? '').toLocaleLowerCase('vi').includes(needle)
}

export function filterByQuery(items, query, textsForItem) {
  const needle = normalizeQuery(query)
  if (!needle) return items
  return items.filter(item => textsForItem(item).some(text => String(text ?? '').toLocaleLowerCase('vi').includes(needle)))
}

export function suggestionValues(items, textsForItem) {
  const seen = new Set()
  const values = []
  for (const item of items) {
    for (const text of textsForItem(item)) {
      const trimmed = String(text ?? '').trim()
      if (!trimmed) continue
      const key = trimmed.toLocaleLowerCase('vi')
      if (seen.has(key)) continue
      seen.add(key)
      values.push(trimmed)
    }
  }
  return values.sort((a, b) => a.localeCompare(b, 'vi'))
}

export function expenseSearchTexts(row) {
  const amount = row?.amount
  const date = row?.date
  const formattedDate = date ? formatDate(date) : ''
  return [
    row?.name,
    row?.notes,
    row?.payer,
    amount,
    amount === 0 || amount ? formatMoney(amount) : '',
    date,
    formattedDate === '—' ? '' : formattedDate,
  ]
}

export function favouriteSearchTexts(row, checkIn) {
  return checkIn ? [row?.place, row?.location] : [row?.name, row?.location]
}

export function searchListId(id) {
  return `${id}-list`
}

export function SectionSearchList({ id, suggestions, value }) {
  const options = normalizeQuery(value) ? suggestions : []
  return h('datalist', { id: searchListId(id) }, options.map(option => h('option', { key: option, value: option })))
}

export function SectionSearch({ id, value, onChange, suggestions, placeholder, listInline = true }) {
  const listId = searchListId(id)
  const hasQuery = Boolean(normalizeQuery(value))
  return h('div', { className: 'section-search' },
    h('label', { htmlFor: id }, 'Tìm kiếm'),
    h('input', {
      id,
      type: 'search',
      value,
      list: hasQuery ? listId : undefined,
      autoComplete: 'off',
      placeholder,
      onChange: event => onChange(event.target.value),
    }),
    listInline ? SectionSearchList({ id, suggestions, value }) : null,
  )
}
