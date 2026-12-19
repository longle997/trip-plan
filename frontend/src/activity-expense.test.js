import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { formatMoney } from './model.js'
import { activityOptions, activitySpendTotal, expensesForActivity, parseOptionalAmount, syncActivityExpense, unlinkActivityExpenses } from './activityExpense.js'

const people = [{ id: 'p1', name: 'Lena Park' }, { id: 'p2', name: 'Mina Sato' }]
const trip = {
  people,
  expenses: [{ id: 'e1', name: 'Taxi', amount: 25000, payer: 'Mina Sato', date: '2026-07-18', notes: '', values: {} }],
  days: [{ id: 'd1', date: '2026-07-18', activities: [{ id: 'a1', name: 'Đến nơi và nhận phòng', time: '10:30' }] }],
}

test('optional amount is empty, a positive integer, or rejected', () => {
  assert.equal(parseOptionalAmount(''), null)
  assert.equal(parseOptionalAmount('  '), null)
  assert.equal(parseOptionalAmount('150000'), 150000)
  assert.equal(parseOptionalAmount('150,000'), 150000)
  assert.throws(() => parseOptionalAmount('0'), /số tiền/)
  assert.throws(() => parseOptionalAmount('abc'), /số tiền/)
})

test('activity spend helpers find linked rows and total once', () => {
  const expenses = [
    { id: 'e1', amount: 150000, activityId: 'a1' },
    { id: 'e2', amount: 25000 },
    { id: 'e3', amount: 10000, activityId: 'a1' },
  ]
  assert.deepEqual(expensesForActivity(expenses, 'a1').map(item => item.id), ['e1', 'e3'])
  assert.equal(activitySpendTotal(expenses, 'a1'), 160000)
  assert.equal(activitySpendTotal(expenses, 'missing'), 0)
  assert.deepEqual(activityOptions(trip.days), [{ id: 'a1', dayId: 'd1', date: '2026-07-18', label: 'Ngày 1 · Đến nơi và nhận phòng' }])
})

test('adding spend from an activity writes one expense counted in the total', () => {
  const next = syncActivityExpense(trip, {
    activityId: 'a1',
    name: 'Đến nơi và nhận phòng',
    date: '2026-07-18',
    time: '10:30',
    amountText: '150000',
    payerId: 'p1',
    participantMode: 'all',
    participantIds: [],
  })
  assert.equal(next.expenses.length, 2)
  const linked = next.expenses.find(item => item.activityId === 'a1')
  assert.equal(linked.amount, 150000)
  assert.equal(linked.payer, 'Lena Park')
  assert.equal(linked.name, 'Đến nơi và nhận phòng')
  assert.equal(linked.date, '2026-07-18')
  assert.equal(linked.time, '10:30')
  assert.equal(next.settlement.expenses[linked.id].mode, 'all')
  assert.equal(next.settlement.expenses[linked.id].participantIds.length, 0)
  assert.equal(next.settlement.expenses[linked.id].payerId, 'p1')
  assert.equal(activitySpendTotal(next.expenses, 'a1'), 150000)
  assert.equal(next.expenses.reduce((sum, item) => sum + item.amount, 0), 175000)
})

test('adding spend without a payer is rejected and empty amount unlinks without deleting money', () => {
  assert.throws(() => syncActivityExpense(trip, {
    activityId: 'a1', name: 'Đến nơi', date: '2026-07-18', time: '10:30', amountText: '150000', payerId: '',
  }), /người thanh toán/)
  const created = syncActivityExpense(trip, {
    activityId: 'a1', name: 'Đến nơi và nhận phòng', date: '2026-07-18', time: '10:30', amountText: '150000', payerId: 'p1',
  })
  const cleared = syncActivityExpense(created, {
    activityId: 'a1', name: 'Đến nơi và nhận phòng', date: '2026-07-18', time: '10:30', amountText: '', payerId: '',
  })
  assert.equal(cleared.expenses.length, 2)
  assert.equal(cleared.expenses.some(item => item.activityId === 'a1'), false)
  assert.equal(cleared.expenses.reduce((sum, item) => sum + item.amount, 0), 175000)
})

test('activity spend can split among selected members and rejects an empty selection', () => {
  assert.throws(() => syncActivityExpense(trip, {
    activityId: 'a1', name: 'Đến nơi', date: '2026-07-18', time: '10:30', amountText: '150000', payerId: 'p1',
    participantMode: 'selected', participantIds: [],
  }), /tham gia/)
  const next = syncActivityExpense(trip, {
    activityId: 'a1', name: 'Đến nơi và nhận phòng', date: '2026-07-18', time: '10:30', amountText: '150000', payerId: 'p1',
    participantMode: 'selected', participantIds: ['p1'],
  })
  const linked = next.expenses.find(item => item.activityId === 'a1')
  assert.equal(next.settlement.expenses[linked.id].mode, 'selected')
  assert.deepEqual(next.settlement.expenses[linked.id].participantIds, ['p1'])
  assert.equal(next.settlement.expenses[linked.id].payerId, 'p1')
})

test('Chi phí can attach an existing row to an activity and deleting the activity only unlinks', () => {
  const attached = { ...trip, expenses: [{ ...trip.expenses[0], activityId: 'a1' }] }
  assert.equal(activitySpendTotal(attached.expenses, 'a1'), 25000)
  const next = unlinkActivityExpenses(attached, 'a1')
  assert.equal(next.expenses[0].amount, 25000)
  assert.equal(next.expenses[0].activityId, undefined)
})

test('activity form adds optional Số tiền and payer and keeps current labels', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { ActivityForm } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const html = renderToStaticMarkup(React.createElement(ActivityForm, {
      days: trip.days,
      dayId: 'd1',
      columns: [],
      hourly: false,
      people,
      onSave() {},
      close() {},
    }))
    assert.match(html, /Ngày/)
    assert.match(html, /Buổi/)
    assert.match(html, /Giờ bắt đầu/)
    assert.match(html, /Địa điểm/)
    assert.match(html, /Hoạt động/)
    assert.match(html, /Ghi chú/)
    assert.match(html, /Số tiền \(VND\)/)
    assert.match(html, /Người thanh toán/)
    assert.match(html, /Người tham gia/)
    assert.match(html, /name="amount"/)
    assert.match(html, /name="payerId"/)
    assert.match(html, /name="participantMode"/)
    assert.match(html, /Tất cả thành viên/)
    assert.match(html, /Chọn thành viên/)
    assert.doesNotMatch(html, /name="bill"/)
    assert.doesNotMatch(html, /Chọn ảnh/)
    assert.doesNotMatch(html, /field-group-title|KHI NÀO|GÌ|AI/)
    assert.match(html, /tuỳ chọn/)
    assert.match(html, /Thêm hoạt động/)
  } finally { await server.close() }
})

test('activity cards show linked money, outline chips, combined Xem thêm, and a desktop spend column', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const money = formatMoney(150000)
    const view = {
      mode: 'parts',
      columns: {},
      people,
      expenses: [{ id: 'e4', name: 'Đến nơi và nhận phòng', amount: 150000, payer: 'Lena Park', date: '2026-07-18', notes: '', values: {}, activityId: 'a1' }],
      days: [{
        id: 'd1',
        date: '2026-07-18',
        activities: [{ id: 'a1', name: 'Đến nơi và nhận phòng', time: '10:30', location: 'Shibuya', note: 'Nhận phòng', part: 'Morning', values: {} }],
      }],
    }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip: view, editable: true, busy: false, modal: {}, save() {} }))
    assert.match(html, new RegExp(money.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(html, />Số tiền</)
    assert.match(html, /<th scope="col">[\s\S]*Giờ bắt đầu[\s\S]*Hoạt động[\s\S]*Địa điểm[\s\S]*Số tiền[\s\S]*Ghi chú/)
    assert.match(html, /Xem bản đồ/)
    assert.match(html, /<td class="notes-value">[\s\S]*itinerary-note-disclosure[\s\S]*Ghi chú/)
    assert.match(html, />Xem thêm</)
    const more = html.match(/<details class="[^"]*itinerary-more-disclosure[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(more, /Ghi chú · Nhận phòng/)
    assert.match(more, new RegExp(`Chi phí · ${money.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    const actions = html.match(/class="itinerary-mobile-actions">[\s\S]*?<\/div>/)?.[0] || ''
    assert.doesNotMatch(actions, /Thêm chi phí/)
    assert.doesNotMatch(actions, /button-primary/)
    assert.doesNotMatch(actions, /itinerary-mobile-note|itinerary-note-disclosure|>Ghi chú</)
    assert.match(actions, /class="map-link"/)
    assert.match(actions, /itinerary-more-disclosure/)
    assert.equal((actions.match(/Xem bản đồ/g) || []).length, 1)
    assert.equal((actions.match(/Xem thêm/g) || []).length, 1)
    const viewer = renderToStaticMarkup(React.createElement(Itinerary, { trip: view, editable: false, busy: false, modal: {} }))
    assert.match(viewer, new RegExp(money.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(viewer, />Xem thêm</)
    assert.doesNotMatch(viewer, /Thêm hoạt động/)
  } finally { await server.close() }
})

test('Chi phí form keeps current fields and adds an optional activity picker', async () => {
  const source = await readFile(new URL('./Sections.jsx', import.meta.url), 'utf8')
  assert.match(source, /name="activityId"/)
  assert.match(source, /Hoạt động/)
  assert.match(source, /addLabel: 'Thêm khoản chi'/)
  assert.match(source, /label: 'Nội dung'/)
  assert.match(source, /Người thanh toán/)
  assert.match(source, /Người tham gia/)
  assert.match(source, /Chọn ảnh/)
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const html = renderToStaticMarkup(React.createElement(Sections, {
      trip: { ...trip, expenses: [{ id: 'e1', name: 'Taxi', amount: 25000, payer: 'Mina Sato', date: '2026-07-18', notes: '', values: {}, activityId: 'a1' }], columns: {}, fund: { initial: 1000000, contributions: [] } },
      sectionId: 'expenses',
      editable: true,
      busy: false,
      modal: {},
      save() {},
    }))
    assert.match(html, /Thêm khoản chi/)
    assert.match(html, /Tìm khoản chi/)
    assert.match(html, /Tổng quỹ/)
    assert.match(html, /Đã chi/)
    assert.match(html, /Số dư hiện tại/)
    assert.match(html, />Taxi</)
    const spent = html.match(/<span>Đã chi<\/span><strong>([^<]*)<\/strong>/)
    assert.equal(spent?.[1], formatMoney(25000))
  } finally { await server.close() }
})
