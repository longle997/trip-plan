import { useRef, useState } from 'react'
import { EditorForm, Field } from './ui.jsx'
import { parseWorkbook, replaceTripData, sheets, templateSheets } from './excelImport.js'

const maxFileSize = 5 * 1024 * 1024

export default function ExcelImport({ trip, save, close }) {
  const [parsed, setParsed] = useState(null)
  const [failure, setFailure] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const request = useRef(0)

  async function download() {
    try {
      setFailure('')
      const { default: writeExcelFile } = await import('write-excel-file/browser')
      await writeExcelFile(templateSheets()).toFile('TripPlan-mau-nhap.xlsx')
    } catch { setFailure('Không thể tải mẫu. Vui lòng thử lại.') }
  }
  async function choose(event) {
    const token = ++request.current
    const file = event.target.files?.[0]
    setParsed(null); setConfirmed(false); setFailure('')
    if (!file) { setLoading(false); return }
    if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > maxFileSize) {
      setLoading(false); setFailure('Chọn tệp .xlsx không lớn hơn 5 MB.'); return
    }
    setLoading(true)
    try {
      const { default: readExcelFile } = await import('read-excel-file/browser')
      const imported = parseWorkbook(await readExcelFile(file))
      if (token === request.current) setParsed(imported)
    } catch (error) {
      if (token === request.current) setFailure(error.message || 'Không thể đọc tệp Excel. Hãy kiểm tra lại mẫu.')
    } finally { if (token === request.current) setLoading(false) }
  }
  return <EditorForm close={close} submitLabel="Xác nhận thay thế" onSave={async () => {
    if (loading || !parsed) throw new Error('Chọn một tệp hợp lệ trước khi nhập.')
    if (!confirmed) throw new Error('Xác nhận thay thế dữ liệu trước khi nhập.')
    await save(replaceTripData(trip, parsed), 'Đã nhập dữ liệu từ Excel.', { strictRevision: true })
  }}>
    <p>Tải mẫu, điền dữ liệu vào các trang tính rồi chọn tệp .xlsx để xem trước. Nhập ngày theo YYYY-MM-DD và giờ theo HH:MM; định dạng số điện thoại dạng văn bản để giữ số 0 đầu.</p>
    <button type="button" className="button button-small" onClick={download}>Tải mẫu Excel</button>
    <Field label="Chọn tệp Excel"><input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={choose} /></Field>
    {loading && <p role="status">Đang kiểm tra tệp…</p>}
    {failure && <p className="form-error" role="alert">{failure}</p>}
    {parsed && <div aria-live="polite">
      <p><strong>Dữ liệu trong tệp:</strong> {sheets.map(sheet => `${sheet.name}: ${parsed[sheet.key].length}`).join(' · ')}</p>
      <p><strong>Lưu ý:</strong> Toàn bộ lịch trình, thành viên, chi phí, khách sạn, di chuyển và xe thuê hiện tại sẽ bị thay thế, kể cả các trang tính trống. Ảnh khách sạn, hóa đơn, bình chọn và dữ liệu trong cột tùy chỉnh của các dòng cũ sẽ bị xóa. Tên chuyến đi, quyền chia sẻ và mục tùy chỉnh được giữ lại.{trip.fund && ' Quỹ được giữ lại và số dư sẽ tính lại theo chi phí mới.'}</p>
      <label><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> Tôi hiểu và đồng ý thay thế dữ liệu trên.</label>
    </div>}
  </EditorForm>
}
