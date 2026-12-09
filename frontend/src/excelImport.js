import { newId, standardSectionIds } from './model.js'

// Column labels are the workbook contract; every sheet must be present even when empty.
export const sheets = [
  { name: 'Lịch trình', key: 'activities', columns: ['Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Chi tiết', 'Địa điểm', 'Ghi chú'] },
  { name: 'Thành viên', key: 'people', columns: ['Tên', 'Số điện thoại'] },
  { name: 'Chi phí', key: 'expenses', columns: ['Nội dung', 'Số tiền (VND)', 'Người thanh toán', 'Ngày (YYYY-MM-DD)', 'Ghi chú'] },
  { name: 'Khách sạn', key: 'hotels', columns: ['Tên', 'Địa điểm', 'Số điện thoại'] },
  { name: 'Di chuyển', key: 'transit', columns: ['Loại (Máy bay/Ô tô)', 'Giờ khởi hành', 'Giờ đến', 'Điểm đón', 'Số điện thoại', 'Ngày (YYYY-MM-DD)', 'Tên', 'Ngày đến (YYYY-MM-DD)'] },
  { name: 'Xe thuê', key: 'rentalVehicles', columns: ['Tên', 'Số điện thoại', 'Địa điểm', 'Ngày nhận (YYYY-MM-DD)', 'Ngày trả (YYYY-MM-DD)'] },
]
export const templateSheets = () => sheets.map(sheet => ({ sheet: sheet.name, data: [sheet.columns.map(value => ({ value, fontWeight: 'bold' }))] }))
const text = value => value == null ? '' : String(value).trim()
function date(value) {
  if (value == null || value === '') return ''
  if (value instanceof Date && Number.isFinite(value.valueOf())) value = value.toISOString().slice(0, 10)
  else if (typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 2958465) value = new Date(Math.round((value - 25569) * 86400000)).toISOString().slice(0, 10)
  value = text(value)
  const d = new Date(`${value}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') || !Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== value) throw new Error('Ngày phải có định dạng YYYY-MM-DD.')
  return value
}
function time(value) {
  if (value == null || value === '') return ''
  if (value instanceof Date && Number.isFinite(value.valueOf())) {
    if (value.getUTCSeconds() || value.getUTCMilliseconds()) throw new Error('Giờ chỉ hỗ trợ đến phút.')
    return `${String(value.getUTCHours()).padStart(2, '0')}:${String(value.getUTCMinutes()).padStart(2, '0')}`
  }
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.round(value * 1440)
    if (minutes >= 1440) throw new Error('Giờ không hợp lệ.')
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  }
  value = text(value)
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Giờ phải có định dạng HH:MM.')
  return value
}
function required(value, label, limit = 120) {
  value = text(value)
  if (!value || value.length > limit) throw new Error(`${label} là bắt buộc (tối đa ${limit} ký tự).`)
  return value
}
function optional(value, label, limit) {
  value = text(value)
  if (value.length > limit) throw new Error(`${label} tối đa ${limit} ký tự.`)
  return value
}
const phone = value => optional(value, 'Số điện thoại', 40)
const parsers = {
  activities: r => {
    const day = Number(r[0]); if (!Number.isInteger(day) || day < 1 || day > 366) throw new Error('Ngày số phải từ 1 đến 366.')
    const start = time(r[3])
    const part = { 'Sáng': 'Morning', 'Chiều': 'Afternoon', 'Tối': 'Night' }[text(r[2])] || (!text(r[2]) ? (!start || start < '12:00' ? 'Morning' : start < '18:00' ? 'Afternoon' : 'Night') : null)
    if (!part) throw new Error('Buổi phải là Sáng, Chiều hoặc Tối.')
    return { day, date: date(r[1]), part, time: start, name: required(r[4], 'Hoạt động'), detail: optional(r[5], 'Chi tiết', 160), location: optional(r[6], 'Địa điểm', 160), note: optional(r[7], 'Ghi chú', 500) }
  },
  people: r => ({ name: required(r[0], 'Tên'), phone: phone(r[1]) }),
  expenses: r => { const amount = Number(r[1]); if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('Số tiền phải là số nguyên dương.'); return { name: required(r[0], 'Nội dung'), amount, payer: required(r[2], 'Người thanh toán'), date: date(r[3]), notes: optional(r[4], 'Ghi chú', 500), images: [] } },
  hotels: r => ({ name: required(r[0], 'Tên'), location: required(r[1], 'Địa điểm', 160), phone: phone(r[2]), photos: [] }),
  transit: r => { const mode = { 'Máy bay': 'Plane', 'Ô tô': 'Car' }[text(r[0])]; if (!mode) throw new Error('Loại phải là Máy bay hoặc Ô tô.'); const start = time(r[1]); if (!start) throw new Error('Giờ khởi hành là bắt buộc.'); return { mode, start, arrival: time(r[2]), pickup: required(r[3], 'Điểm đón', 160), phone: phone(r[4]), date: date(r[5]), name: optional(r[6], 'Tên', 120), arrivalDate: date(r[7]) } },
  rentalVehicles: r => ({ name: required(r[0], 'Tên'), phone: phone(r[1]), location: optional(r[2], 'Địa điểm', 160), pickupDate: date(r[3]), returnDate: date(r[4]) }),
}
export function parseWorkbook(workbook) {
  if (!Array.isArray(workbook) || workbook.length !== sheets.length) throw new Error('Hãy dùng đúng mẫu Excel, gồm đầy đủ các trang tính.')
  const result = {}
  for (const spec of sheets) {
    const matches = workbook.filter(sheet => sheet.sheet === spec.name)
    if (matches.length !== 1 || !Array.isArray(matches[0].data)) throw new Error(`Không tìm thấy trang tính ${spec.name}.`)
    const rows = matches[0].data
    if (rows.length > 1001) throw new Error(`${spec.name}: tối đa 1000 dòng dữ liệu.`)
    const columns = spec.key === 'transit' && !text(rows[0]?.[6]) ? spec.columns.slice(0, 6)
      : spec.key === 'transit' && !text(rows[0]?.[7]) ? spec.columns.slice(0, 7) : spec.columns
    if (columns.some((header, index) => text(rows[0]?.[index]) !== header) || (rows[0] || []).slice(columns.length).some(text)) throw new Error(`${spec.name}: tiêu đề cột không đúng mẫu.`)
    result[spec.key] = []
    for (let index = 1; index < rows.length; index++) {
      const row = rows[index] || []
      if (!row.some(value => value != null && text(value))) continue
      try {
        if (row.slice(columns.length).some(text)) throw new Error('Có dữ liệu ngoài các cột của mẫu.')
        result[spec.key].push(parsers[spec.key](row))
      } catch (error) { throw new Error(`${spec.name}, dòng ${index + 1}: ${error.message}`) }
    }
  }
  if (!Object.values(result).some(rows => rows.length)) throw new Error('Tệp chưa có dữ liệu để nhập.')
  const dates = new Map()
  for (const activity of result.activities) {
    if (activity.date && dates.has(activity.day) && dates.get(activity.day) !== activity.date) throw new Error(`Lịch trình: các ngày của Ngày ${activity.day} không khớp.`)
    if (activity.date) dates.set(activity.day, activity.date)
  }
  return result
}
export function replaceTripData(trip, imported, id = newId) {
  if (trip.settlement) throw new Error('Không thể thay thế dữ liệu Excel khi chuyến đi đã có thông tin quyết toán; dữ liệu thành viên và đóng góp cần được giữ lại.')
  const count = Math.max(1, ...imported.activities.map(row => row.day))
  const days = Array.from({ length: count }, () => ({ id: id(), date: '', activities: [] }))
  for (const { day, date, ...activity } of imported.activities) {
    if (date) days[day - 1].date = date
    days[day - 1].activities.push({ ...activity, id: id(), map: '', values: {} })
  }
  const rows = key => imported[key].map(row => ({ ...row, id: id(), values: {} }))
  return { ...trip, days, people: rows('people'), expenses: rows('expenses'), hotels: rows('hotels'), votes: {}, transit: rows('transit'), rentalVehicles: rows('rentalVehicles'), sectionOrder: [...new Set([...(trip.sectionOrder || standardSectionIds), ...standardSectionIds])] }
}
