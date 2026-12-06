import { EditorForm, Field } from './ui.jsx'
import { formatMoney, newId } from './model.js'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'

function readAmount(value, allowZero) {
  const raw = String(value ?? '').trim()
  const amount = parseNumberInput(raw)
  if (!Number.isFinite(amount)) throw new Error('Nhập số tiền nguyên bằng VND.')
  if (!Number.isSafeInteger(amount) || amount < (allowZero ? 0 : 1)) throw new Error(allowZero ? 'Nhập số tiền nguyên không âm bằng VND.' : 'Nhập số tiền nguyên dương bằng VND.')
  return amount
}

export function fundTotals(fund, expenses) {
  const initial = BigInt(fund.initial)
  const contributions = (fund.contributions || []).reduce((sum, item) => sum + BigInt(item.amount), 0n)
  const spending = expenses.reduce((sum, item) => sum + BigInt(item.amount), 0n)
  return { initial, contributions, spending, balance: initial + contributions - spending }
}

export default function Fund({ trip, editable, busy, save, modal }) {
  const fund = trip.fund
  function openAmount() {
    const initial = !fund
    modal.open(initial ? 'Tạo quỹ chuyến đi' : 'Thêm tiền vào quỹ', <EditorForm close={modal.close} submitLabel={initial ? 'Tạo quỹ' : 'Thêm tiền'} onSave={data => {
      const amount = readAmount(data.get('amount'), initial)
      const nextFund = initial ? { initial: amount, contributions: [] } : { ...fund, contributions: [...(fund.contributions || []), { id: newId(), amount }] }
      return save({ ...trip, fund: nextFund }, initial ? 'Đã tạo quỹ chuyến đi.' : 'Đã thêm tiền vào quỹ.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại quỹ trước khi lưu.' })
    }}>
      <Field label={initial ? 'Số tiền ban đầu (VND)' : 'Số tiền thêm (VND)'}><NumberInput name="amount" required /></Field>
      {initial && <p className="field-help">Số tiền ban đầu được giữ nguyên. Tất cả khoản chi, bao gồm khoản đã có, được trừ khỏi quỹ.</p>}
    </EditorForm>)
  }
  const totals = fund ? fundTotals(fund, trip.expenses || []) : null
  return <section className="fund-card" aria-labelledby="fund-title">
    <div className="fund-card-heading"><div><h3 id="fund-title">Quỹ chuyến đi</h3>{!fund && <p>Khởi tạo quỹ để theo dõi số dư sau các khoản chi.</p>}</div>
      {editable && <button type="button" className="button button-small" disabled={busy} onClick={openAmount}>{fund ? '＋ Thêm tiền' : 'Tạo quỹ'}</button>}</div>
    {totals && <div className="fund-values" aria-live="polite">
      <div><span>Quỹ ban đầu</span><strong>{formatMoney(totals.initial)}</strong></div>
      <div><span>Đã thêm</span><strong>{formatMoney(totals.contributions)}</strong></div>
      <div><span>Đã chi</span><strong>{formatMoney(totals.spending)}</strong></div>
      <div><span>Số dư hiện tại</span><strong className={totals.balance < 0n ? 'fund-negative' : ''}>{formatMoney(totals.balance)}</strong></div>
    </div>}
  </section>
}
