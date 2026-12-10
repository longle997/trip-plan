import Icon from './Icons.jsx'
import { useState } from 'react'
import { EditorForm, Field } from './ui.jsx'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'
import { calculateSettlement, prepareSettlement } from './settlement.js'
import { formatMoney, newId } from './model.js'

export default function SettlementPanel({ trip, editable, busy, save, modal }) {
  const [showResult, setShowResult] = useState(false)
  const data = prepareSettlement(trip)
  const result = calculateSettlement({ ...trip, settlement: data })
  function addDeposit(existing = null) {
    const availablePeople = [...trip.people, ...data.people.filter(person => person.id === existing?.personId && !trip.people.some(current => current.id === person.id))]
    modal.open(existing ? 'Sửa đóng góp' : 'Thêm đóng góp', <EditorForm close={modal.close} submitLabel={existing ? 'Lưu' : 'Thêm đóng góp'} onSave={async form => {
      const personId = String(form.get('personId') || '')
      const amount = parseNumberInput(form.get('amount'))
      const kind = existing?.kind || String(form.get('kind') || '')
      const date = String(form.get('date') || '')
      if (!availablePeople.some(person => person.id === personId)) throw new Error('Chọn thành viên đóng góp.')
      if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('Nhập số tiền nguyên dương bằng VND.')
      if (!['initial', 'additional'].includes(kind)) throw new Error('Chọn loại đóng góp.')
      const id = existing?.id || newId()
      const fund = trip.fund || { initial: 0, contributions: [] }
      const initial = kind === 'initial' ? fund.initial - (existing?.amount || 0) + amount : fund.initial
      if (!Number.isSafeInteger(initial)) throw new Error('Số tiền vượt quá giới hạn cho phép.')
      const additions = fund.contributions || []
      const nextAdditions = kind !== 'additional' ? additions : existing ? additions.map(item => item.id === id ? { ...item, amount, date } : item) : [...additions, { id, amount, date }]
      const nextFund = { ...fund, initial, contributions: nextAdditions }
      const record = { id, personId, amount, kind, date }
      const settlement = { ...data, deposits: existing ? data.deposits.map(item => item.id === id ? record : item) : [...data.deposits, record] }
      await save({ ...trip, fund: nextFund, settlement }, 'Đã thêm đóng góp.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Kiểm tra lại đóng góp trước khi lưu.' })
    }}>
    <Field label="Thành viên"><select name="personId" defaultValue={existing?.personId || ''} required><option value="" disabled>Chọn thành viên</option>{availablePeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
      <Field label="Số tiền (VND)"><NumberInput name="amount" defaultValue={existing?.amount ?? ''} required /></Field>
      {!existing && <Field label="Loại đóng góp"><select name="kind" defaultValue="initial"><option value="initial">Quỹ ban đầu</option><option value="additional">Đóng góp thêm</option></select></Field>}
      <Field label="Ngày (không bắt buộc)"><input type="date" name="date" defaultValue={existing?.date || ''} max="9999-12-31" /></Field>
    </EditorForm>)
  }
  function removeDeposit(deposit) {
    const name = data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'
    modal.open('Xóa đóng góp?', <EditorForm close={modal.close} submitLabel="Xóa đóng góp" onSave={() => {
      const fund = trip.fund || { initial: 0, contributions: [] }
      const nextFund = { ...fund, initial: deposit.kind === 'initial' ? fund.initial - deposit.amount : fund.initial,
        contributions: deposit.kind === 'additional' ? fund.contributions.filter(item => item.id !== deposit.id) : fund.contributions }
      return save({ ...trip, fund: nextFund, settlement: { ...data, deposits: data.deposits.filter(item => item.id !== deposit.id) } }, 'Đã xóa đóng góp.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Kiểm tra lại đóng góp trước khi lưu.' })
    }} />, `Xóa đóng góp ${formatMoney(deposit.amount)} của ${name}?`)
  }
  return <section className="settlement-panel" aria-label="Đóng góp và quyết toán">
    <div className="fund-card-heading"><h3>Đóng góp của thành viên</h3>{editable && <button type="button" className="button button-small" disabled={busy || !trip.people.length} onClick={() => addDeposit()}>＋ Thêm đóng góp</button>}</div>
    {!trip.people.length && <p>Thêm thành viên trước khi ghi đóng góp.</p>}
    {data.deposits.length ? <ul className="settlement-deposits">{data.deposits.map(deposit => <li key={deposit.id}><strong>{data.people.find(person => person.id === deposit.personId)?.name || 'Không rõ thành viên'}</strong><span className="settlement-deposit-detail"><span className="settlement-chip">{formatMoney(deposit.amount)}</span><span className="settlement-chip">{deposit.kind === 'initial' ? 'Ban đầu' : 'Thêm'}</span>{deposit.date && <span className="settlement-chip">{deposit.date}</span>}</span>{editable && <div className="settlement-actions"><div className="settlement-actions-desktop"><button type="button" className="button button-small" disabled={busy} onClick={() => addDeposit(deposit)} aria-label={`Sửa đóng góp của ${data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'}`}>Sửa</button><button type="button" className="button button-small" disabled={busy} onClick={() => removeDeposit(deposit)} aria-label={`Xóa đóng góp của ${data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'}`}>Xóa</button></div><details className="settlement-actions-mobile" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }} onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus() } }}><summary className="button button-small more-button" aria-label={`Tùy chọn đóng góp của ${data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'}`}><Icon name="caretSquare" /></summary><div className="section-more-menu" onClick={event => { if (event.target.closest('button')) event.currentTarget.parentElement.open = false }}><button type="button" className="button button-small" disabled={busy} onClick={() => addDeposit(deposit)} aria-label={`Sửa đóng góp của ${data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'}`}>Sửa</button><button type="button" className="button button-small" disabled={busy} onClick={() => removeDeposit(deposit)} aria-label={`Xóa đóng góp của ${data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'}`}>Xóa</button></div></details></div>}</li>)}</ul> : <p>Chưa có đóng góp theo thành viên.</p>}
    <button type="button" className="button button-primary" onClick={() => setShowResult(true)}>Chia tiền cuối chuyến</button>
    {showResult && <div className="settlement-results" aria-live="polite"><h3>Kết quả quyết toán</h3>
      {result.issues.length ? <p role="alert">Chưa thể quyết toán đầy đủ. Kiểm tra khoản chi thiếu người tham gia, thành viên đã mất hoặc số tiền quỹ chưa xác định người đóng góp.</p>
        : <ul>{result.rows.map(row => <li key={row.id}><strong>{row.name}</strong><span className="settlement-result-detail"><span className="settlement-chip">Đã góp {formatMoney(row.contributed)}</span><span className="settlement-chip">Phần chi {formatMoney(row.spent)}</span></span><strong className="settlement-result-balance settlement-chip">{row.balance > 0n ? `Chủ quỹ trả lại ${formatMoney(row.balance)}` : row.balance < 0n ? `Còn phải góp ${formatMoney(-row.balance)}` : 'Cân bằng'}</strong></li>)}</ul>}
    </div>}
  </section>
}
