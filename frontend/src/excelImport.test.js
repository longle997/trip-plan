import { test } from 'node:test'
import assert from 'node:assert/strict'
import writeExcelFile from 'write-excel-file/node'
import readExcelFile from 'read-excel-file/node'
import { parseWorkbook, replaceTripData, templateSheets } from './excelImport.js'

const populated = () => {
  const workbook = templateSheets()
  const row = values => values.map(value => ({ value }))
  workbook[0].data.push(row([1, '2026-12-30', 'Sáng', '07:30', 'Ăn sáng', '', 'Đà Lạt', '']))
  workbook[1].data.push(row(['Lan', '0912345678']))
  workbook[2].data.push(row(['Ăn sáng', 100000, 'Lan', '2026-12-30', '']))
  workbook[3].data.push(row(['Khách sạn', 'Đà Lạt', '']))
  workbook[4].data.push(row(['Ô tô', '06:00', '08:00', 'Nhà', '', '2026-12-30']))
  workbook[5].data.push(row(['Thuê xe', '', 'Đà Lạt', '2026-12-30', '2026-12-31']))
  return workbook
}

test('generated workbook round trips and replaces the five trip sections', async () => {
  const buffer = await writeExcelFile(populated()).toBuffer()
  const parsed = parseWorkbook(await readExcelFile(buffer))
  const old = { title: 'Trip', sectionOrder: ['itinerary'], days: [{ id: 'old', activities: [{ id: 'a' }] }], people: [{ id: 'p' }], expenses: [], hotels: [{ id: 'h', photos: [{}] }], votes: { user: 'h' }, transit: [], rentalVehicles: [], customSections: [{ id: 'custom' }] }
  let n = 0
  const result = replaceTripData(old, parsed, () => `id${++n}`)
  assert.equal(result.days[0].date, '2026-12-30')
  assert.equal(result.days[0].activities[0].part, 'Morning')
  assert.equal(result.people[0].phone, '0912345678')
  assert.equal(result.expenses[0].amount, 100000)
  assert.equal(result.transit[0].mode, 'Car')
  assert.equal(result.rentalVehicles[0].name, 'Thuê xe')
  assert.deepEqual(result.votes, {})
  assert.deepEqual(result.hotels[0].photos, [])
  assert.equal(old.days[0].id, 'old')
  assert.deepEqual(result.customSections, old.customSections)
})

test('invalid rows, conflicting dates, and missing sheets fail before replacement', async () => {
  const book = populated()
  book[2].data[1][1].value = -1
  await assert.rejects(async () => parseWorkbook(await readExcelFile(await writeExcelFile(book).toBuffer())), /Chi phí, dòng 2/)
  const invalid = await readExcelFile(await writeExcelFile(populated()).toBuffer())
  invalid[0].data.push([1, '2026-12-31', 'Tối', '20:00', 'Dinner'])
  assert.throws(() => parseWorkbook(invalid), /không khớp/)
  assert.throws(() => parseWorkbook(invalid.slice(1)), /đầy đủ/)
})


test('Excel time cells and blank periods are interpreted correctly', async () => {
  const book = populated()
  book[0].data[1][2] = { value: '' }
  book[0].data[1][3] = { value: 0.8, format: 'hh:mm' }
  book[4].data[1][1] = { value: 0.25, format: 'hh:mm' }
  const parsed = parseWorkbook(await readExcelFile(await writeExcelFile(book).toBuffer()))
  assert.equal(parsed.activities[0].time, '19:12')
  assert.equal(parsed.activities[0].part, 'Night')
  assert.equal(parsed.transit[0].start, '06:00')
})

test('transport name imports from new and legacy templates', async () => {
  const book = populated()
  book[4].data[1].push({ value: 'Airport shuttle' })
  const parsed = parseWorkbook(await readExcelFile(await writeExcelFile(book).toBuffer()))
  assert.equal(parsed.transit[0].name, 'Airport shuttle')
  const legacy = populated()
  legacy[4].data[0].pop()
  assert.equal(parseWorkbook(await readExcelFile(await writeExcelFile(legacy).toBuffer())).transit[0].name, '')
})

test('arrival date imports from the new template while both older templates remain supported', async () => {
  const book = populated()
  book[4].data[1][7] = { value: '2026-12-31' }
  const read = async input => parseWorkbook(await readExcelFile(await writeExcelFile(input).toBuffer()))
  const parsed = await read(book)
  assert.equal(parsed.transit[0].arrivalDate, '2026-12-31')
  assert.equal(replaceTripData({ sectionOrder: [] }, parsed, () => 'id').transit[0].arrivalDate, '2026-12-31')
  for (const count of [6, 7]) {
    const legacy = populated()
    legacy[4].data[0] = legacy[4].data[0].slice(0, count)
    assert.equal((await read(legacy)).transit[0].arrivalDate, '')
  }
  book[4].data[1][7] = { value: '2026-02-30' }
  await assert.rejects(() => read(book), /Di chuyển, dòng 2/)
})
