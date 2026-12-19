import { newId } from './model.js'
import { prepareSettlement } from './settlement.js'

export function parseOptionalAmount(value) {
  const text = String(value ?? '').trim()
  if (!text) return null
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) throw new Error('Nhập số tiền nguyên dương bằng VND.')
  const amount = Number(text.replaceAll(',', ''))
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('Nhập số tiền nguyên dương bằng VND.')
  return amount
}

export function expensesForActivity(expenses, activityId) {
  if (!activityId) return []
  return (expenses || []).filter(expense => expense.activityId === activityId)
}

export function activitySpendTotal(expenses, activityId) {
  return expensesForActivity(expenses, activityId).reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)
}

export function activityOptions(days) {
  return (days || []).flatMap((day, index) => (day.activities || []).map(activity => ({
    id: activity.id,
    dayId: day.id,
    date: day.date || '',
    label: `Ngày ${index + 1}${activity.name ? ` · ${activity.name}` : ''}`,
  })))
}

function withoutActivityLink(expense) {
  const { activityId, ...rest } = expense
  return rest
}

export function unlinkActivityExpenses(trip, activityId) {
  if (!activityId) return trip
  return {
    ...trip,
    expenses: (trip.expenses || []).map(expense => (
      expense.activityId === activityId ? withoutActivityLink(expense) : expense
    )),
  }
}

function participantChoice(people, mode, participantIds) {
  const choiceMode = String(mode || 'all')
  const ids = choiceMode === 'selected' ? [...participantIds || []].map(String) : []
  if ((choiceMode === 'all' && !people.length) || (choiceMode === 'selected' && !ids.length)) {
    throw new Error('Chọn ít nhất một người tham gia.')
  }
  if (!['all', 'selected'].includes(choiceMode) || ids.some(id => !people.some(person => person.id === id))) {
    throw new Error('Người tham gia không hợp lệ.')
  }
  return { mode: choiceMode, participantIds: ids }
}

export function syncActivityExpense(trip, { activityId, name, date, time, amountText, payerId, participantMode, participantIds, members }) {
  const amount = parseOptionalAmount(amountText)
  const expenses = [...(trip.expenses || [])]
  const linked = expenses.filter(expense => expense.activityId === activityId)

  if (amount == null) {
    if (!linked.length) return trip
    return {
      ...trip,
      expenses: expenses.map(expense => (
        expense.activityId === activityId ? withoutActivityLink(expense) : expense
      )),
    }
  }

  const people = members || trip.people || []
  const payer = people.find(person => person.id === payerId)
  if (!payer) throw new Error('Chọn người thanh toán trong danh sách thành viên.')
  const choice = participantChoice(people, participantMode, participantIds)

  const existing = linked[0]
  const row = existing
    ? {
      ...existing,
      amount,
      payer: payer.name,
      date: date || existing.date || '',
      time: time || existing.time || '',
      name: !existing.name || existing.name === name ? name : existing.name,
      activityId,
    }
    : {
      id: newId(),
      name,
      amount,
      payer: payer.name,
      date: date || '',
      time: time || '',
      notes: '',
      values: {},
      activityId,
    }

  const nextExpenses = existing
    ? expenses.map(expense => expense.id === row.id ? row : expense)
    : [...expenses, row]
  const settlement = prepareSettlement({ ...trip, expenses: nextExpenses })
  settlement.expenses = {
    ...settlement.expenses,
    [row.id]: { ...choice, payerId: payer.id },
  }
  return { ...trip, expenses: nextExpenses, settlement }
}
