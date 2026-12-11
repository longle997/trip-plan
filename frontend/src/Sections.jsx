import Icon, { ColumnLabel } from './Icons.jsx'
import SecureImage from './SecureImage.jsx'
import Fund from './Fund.jsx'
import SettlementPanel, { openContributionDialog } from './SettlementPanel.jsx'
import { prepareSettlement } from './settlement.js'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'
import { Fragment, useState } from 'react'
import { ColumnControls, CustomCells, CustomFields, CustomHeaders, EditorForm, Field, MobileCustomDetails, MoreMenu, RemoveButton, readCustomValues } from './ui.jsx'
import { formatDate, formatMoney, hotelTally, mapUrl, newId } from './model.js'

const contactField = { name: 'phone', label: 'Số điện thoại', type: 'tel', maxLength: 40 }
const dateField = { name: 'date', label: 'Ngày', type: 'date' }
const nameField = { name: 'name', label: 'Tên', required: true, maxLength: 120 }
const transitModes = { Plane: 'Máy bay', Car: 'Ô tô' }
const fieldIcons = { name: 'people', phone: 'phone', amount: 'expenses', payer: 'people', date: 'itinerary', notes: 'custom', mode: 'transit', start: 'clock', arrival: 'clock', pickup: 'pin', location: 'pin', pickupDate: 'itinerary', returnDate: 'itinerary' }
const sectionFields = {
  people: {
    title: 'Thành viên chuyến đi',
    description: 'Danh sách tên và số điện thoại của nhóm.',
    addLabel: 'Thêm thành viên',
    editLabel: 'Sửa thông tin thành viên',
    fields: [nameField, contactField],
  },
  expenses: {
    title: 'Chi phí chuyến đi',
    description: 'Ghi lại khoản chi của nhóm và đính kèm ảnh hóa đơn. Mọi khoản chi được ghi bằng đồng Việt Nam.',
    addLabel: 'Thêm khoản chi',
    editLabel: 'Sửa khoản chi',
    fields: [
      { ...nameField, label: 'Nội dung' },
      { name: 'amount', label: 'Số tiền', type: 'number', required: true },
      { name: 'payer', label: 'Người thanh toán', required: true, maxLength: 120 },
      dateField,
      { name: 'notes', label: 'Ghi chú', maxLength: 500 },
    ],
  },
  transit: {
    title: 'Di chuyển',
    description: 'Lưu giờ khởi hành, điểm đón và số điện thoại liên hệ ở một nơi.',
    addLabel: 'Thêm phương tiện',
    editLabel: 'Sửa phương tiện',
    fields: [
      { name: 'name', label: 'Tên', maxLength: 120 },
      { name: 'mode', label: 'Loại phương tiện', options: transitModes },
      { name: 'start', label: 'Giờ khởi hành', type: 'time', required: true },
      { ...dateField, label: 'Ngày khởi hành' },
      { name: 'arrival', label: 'Giờ đến', type: 'time' },
      { name: 'arrivalDate', label: 'Ngày đến', type: 'date' },
      { name: 'pickup', label: 'Điểm đón', required: true, maxLength: 160 },
      contactField,
    ],
  },
  rentalVehicles: {
    title: 'Xe thuê', description: 'Lưu thông tin nhận và trả xe thuê.',
    addLabel: 'Thêm xe thuê', editLabel: 'Sửa xe thuê',
    fields: [
      { ...nameField, label: 'Tên' },
      { name: 'pickupDate', label: 'Ngày nhận xe', type: 'date' },
      { name: 'returnDate', label: 'Ngày trả xe', type: 'date' },
      { name: 'location', label: 'Địa điểm', maxLength: 160 },
      contactField,
    ],
  },
}

const imageTypes = 'image/jpeg,image/png,image/webp,image/gif'

function TextField({ field, value }) {
  const { name, label, type = 'text', required, options, maxLength } = field
  return <Field label={type === 'number' ? 'Số tiền (VND)' : label}>
    {options
      ? <select name={name} defaultValue={value}>{Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
      : type === 'number' ? <NumberInput name={name} defaultValue={value ?? ''} required={required} />
        : <input name={name} type={type} defaultValue={value ?? ''} required={required} maxLength={maxLength}
          max={type === 'date' ? '9999-12-31' : undefined} />}
  </Field>
}

function ParticipantPicker({ people, choice, currentIds }) {
  const [mode, setMode] = useState(choice?.mode || 'all')
  return <><Field label="Người tham gia"><select name="participantMode" value={mode} onChange={event => setMode(event.target.value)}><option value="all">Tất cả thành viên</option><option value="selected">Chọn thành viên</option></select></Field>
    {mode === 'selected' && <fieldset className="participant-choices"><legend>Chọn ít nhất một người</legend>{people.map(person => <label key={person.id}><input type="checkbox" name="participantIds" value={person.id} defaultChecked={choice?.participantIds?.includes(person.id) || false} /> {person.name}{currentIds.has(person.id) ? '' : ' (đã rời chuyến đi)'}</label>)}</fieldset>}</>
}

function readFields(data, fields) {
  const values = {}
  for (const { name, label, type, required } of fields) {
    const value = String(data.get(name) ?? '').trim()
    if (required && !value) throw new Error(`Nhập ${label.toLocaleLowerCase('vi-VN')}.`)
    if (type === 'number') {
      const amount = parseNumberInput(value)
      if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('Nhập số tiền nguyên dương bằng VND.')
      values[name] = amount
    } else {
      values[name] = value
    }
  }
  return values
}

function selectedFiles(data, key) {
  return data.getAll(key).filter(file => typeof file !== 'string' && file.size > 0)
}

function Attachment({ image }) {
  return <SecureImage className="bill-image" src={image.url} alt={image.name || 'Ảnh đính kèm'} />
}

export function nextPhotoIndex(index, direction, count) {
  return Math.max(0, Math.min(count - 1, index + direction))
}

export function HotelPhotoViewer({ photos, initialIndex, hotelName, onDelete, busy }) {
  const [index, setIndex] = useState(initialIndex)
  const photo = photos[index]
  function move(direction) {
    setIndex(current => nextPhotoIndex(current, direction, photos.length))
  }
  return <div className="photo-viewer" tabIndex={0} aria-label={`Ảnh khách sạn ${hotelName}`} onKeyDown={event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      move(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }}>
    <SecureImage className="bill-image photo-viewer-image" src={photo.url} alt={`${hotelName} · Ảnh ${index + 1}`} />
    {photos.length > 1 && <div className="photo-viewer-controls">
      <button type="button" className="button button-small" aria-label="Ảnh trước" disabled={index === 0} onClick={() => move(-1)}>‹</button>
      <span aria-live="polite">{index + 1} / {photos.length}</span>
      <button type="button" className="button button-small" aria-label="Ảnh tiếp theo" disabled={index === photos.length - 1} onClick={() => move(1)}>›</button>
    </div>}
    {onDelete && <div className="photo-viewer-actions"><button type="button" className="button photo-viewer-delete" disabled={busy} onClick={() => onDelete(photo)}><Icon name="delete" /> Xóa ảnh</button></div>}
  </div>
}

function AddAction({ label, onClick, busy }) {
  return <button type="button" className="button button-primary button-small" disabled={busy} onClick={onClick}><Icon name="add" />{label}</button>
}

function SectionHeading({ title, description, editable, busy, addLabel, onAdd, expense, icon }) {
  return <div className={`work-heading${expense ? ' expense-heading' : ''}`}>
    <div><h2 className="work-title">{icon && <Icon name={icon} className="section-title-icon" />}{title}</h2><p className="work-subtitle">{description}</p></div>
    {editable && <div className="heading-actions"><AddAction label={addLabel} onClick={onAdd} busy={busy} /></div>}
  </div>
}

function SectionRowActions({ name, editLabel, busy, onEdit, onRemove }) {
  return <>
    <div className="section-row-actions section-desktop-actions">
      <button className="button button-small" type="button" disabled={busy} aria-label={editLabel} onClick={onEdit}><Icon name="edit" /></button>
      <RemoveButton label={`Xóa ${name}`} disabled={busy} onClick={onRemove} />
    </div>
    <MoreMenu className="activity-actions-more">
      <summary className="button more-button" aria-label={`Tùy chọn ${name}`} title={`Tùy chọn ${name}`}><Icon name="caretSquare" /></summary>
      <div className="activity-actions-menu section-more-menu" onClick={event => {
        if (event.target.closest('button')) event.currentTarget.parentElement.open = false
      }}>
        <button className="button button-small" type="button" disabled={busy} onClick={onEdit}><Icon name="edit" />Sửa</button>
        <button className="button button-small" type="button" disabled={busy} onClick={onRemove}><Icon name="delete" />Xóa</button>
      </div>
    </MoreMenu>
  </>
}

export function expenseParticipantNames(trip, expenseId) {
  const current = trip.people || []
  const choice = trip.settlement?.expenses?.[expenseId]
  if (choice?.mode !== 'selected') return current.map(person => person.name)
  const people = new Map([...(trip.settlement?.people || []), ...current].map(person => [person.id, person.name]))
  return (choice.participantIds || []).map(id => people.get(id) || 'Không rõ thành viên')
}

function ParticipantSummary({ names }) {
  if (!names.length) return <span>Chưa có thành viên</span>
  if (names.length <= 2) return <span>{names.join(', ')}</span>
  return <details className="expense-participants"><summary aria-label={`Xem người tham gia: ${names.slice(0, 2).join(', ')}`}><span>{names.slice(0, 2).join(', ')}</span><span className="participant-toggle"><Icon name="caretSquare" /></span></summary><span>{names.slice(2).join(', ')}</span></details>
}

export function TableSection({ trip, sectionId, editable, busy, save, modal, expenseView = 'expenses', setExpenseView, sectionTabs }) {
  const custom = trip.customSections?.find(section => section.id === sectionId)
  const definition = sectionFields[sectionId] ?? {
    title: custom?.name, description: 'Bảng tùy chỉnh để nhóm lưu những điều cần nhớ.',
    addLabel: 'Thêm dòng', editLabel: 'Sửa dòng', fields: [{ ...nameField, label: 'Mục' }],
  }
  const { title, description, addLabel, editLabel, fields } = definition
  const rows = custom ? custom.rows : (trip[sectionId] ?? [])
  const columns = trip.columns?.[sectionId] ?? []
  const expenses = sectionId === 'expenses'
  const mobileCards = ['people', 'expenses', 'transit', 'rentalVehicles'].includes(sectionId)
  const MobileDetails = expenses ? 'details' : 'div'
  const tableFields = sectionId === 'transit' ? fields.filter(field => !['date', 'arrivalDate'].includes(field.name)) : fields
  const tableClass = { people: 'people-table', expenses: 'expense-table', transit: 'transit-table', rentalVehicles: 'rental-table' }[sectionId] ?? 'custom-table'
  const numbered = sectionId === 'people'
  const baseWidth = { people: 480, expenses: 1050, transit: 900, rentalVehicles: 950 }[sectionId] ?? 480
  const columnCount = tableFields.length + columns.length + 2 * Number(expenses) + Number(editable) + Number(numbered)
  const displayRows = expenses ? [...rows].sort((a, b) => {
    if (!a.date) return b.date ? 1 : 0
    if (!b.date) return -1
    return a.date.localeCompare(b.date)
  }) : rows
  const rowGroups = expenses ? displayRows.reduce((groups, row) => {
    const date = row.date || ''
    if (!groups.length || groups[groups.length - 1].date !== date) groups.push({ date, rows: [] })
    groups[groups.length - 1].rows.push(row)
    return groups
  }, []) : [{ rows: displayRows }]

  function persist(nextRows, nextColumns, message) {
    const sectionData = custom
      ? { customSections: trip.customSections.map(section => section.id === sectionId ? { ...section, rows: nextRows } : section) }
      : { [sectionId]: nextRows }
    let settlement = trip.settlement
    if (sectionId === 'people' && settlement) settlement = prepareSettlement({ ...trip, people: nextRows })
    if (expenses && settlement) {
      const ids = new Set(nextRows.map(item => item.id))
      settlement = { ...settlement, expenses: Object.fromEntries(Object.entries(settlement.expenses).filter(([id]) => ids.has(id))) }
    }
    return save({ ...trip, ...sectionData, ...(settlement ? { settlement } : {}), columns: { ...trip.columns, [sectionId]: nextColumns } }, message, settlement ? { strictRevision: true } : undefined)
  }

  function saveRow(row, candidate, message) {
    const nextRows = row ? rows.map(item => item.id === row.id ? candidate : item) : [...rows, candidate]
    return persist(nextRows, columns, message)
  }

  function updateColumns(nextColumns, transformRow) {
    return persist(rows.map(transformRow), nextColumns, 'Đã cập nhật cột.')
  }

  function openRow(row) {
    const heading = row ? editLabel : addLabel
    const oldChoice = trip.settlement?.expenses?.[row?.id]
    const currentIds = new Set((trip.people || []).map(person => person.id))
    const historical = (trip.settlement?.people || []).filter(person => !currentIds.has(person.id) && (oldChoice?.participantIds?.includes(person.id) || oldChoice?.payerId === person.id))
    const selectablePeople = [...(trip.people || []), ...historical]
    const payerMatches = selectablePeople.filter(person => person.name === row?.payer)
    const defaultPayer = oldChoice?.payerId || (payerMatches.length === 1 ? payerMatches[0].id : '')
    modal.open(heading, <EditorForm close={modal.close} submitLabel={row ? 'Lưu' : addLabel} onSave={async data => {
      const values = readFields(data, expenses ? fields.filter(field => field.name !== 'payer') : fields)
      const payerId = expenses ? String(data.get('payerId') || '') : ''
      const payer = expenses ? selectablePeople.find(person => person.id === payerId) : null
      if (expenses && !payer) throw new Error('Chọn người thanh toán trong danh sách thành viên.')
      if (expenses) values.payer = payer.name
      const candidate = { ...row, id: row?.id ?? newId(), ...values, values: readCustomValues(data, columns) }
      let settlement
      if (expenses) {
        const mode = String(data.get('participantMode') || 'all')
        const participantIds = mode === 'selected' ? data.getAll('participantIds').map(String) : []
        if ((mode === 'all' && !trip.people.length) || (mode === 'selected' && !participantIds.length)) throw new Error('Chọn ít nhất một người tham gia.')
        if (!['all', 'selected'].includes(mode) || participantIds.some(id => !selectablePeople.some(person => person.id === id))) throw new Error('Người tham gia không hợp lệ.')
        settlement = prepareSettlement(trip)
        settlement.expenses = { ...settlement.expenses, [candidate.id]: { mode, participantIds, payerId } }
      }
      const [bill] = selectedFiles(data, 'bill')
      if (expenses && bill) candidate.bill = await modal.upload(bill)
      if (expenses) {
        const nextRows = row ? rows.map(item => item.id === row.id ? candidate : item) : [...rows, candidate]
        await save({ ...trip, expenses: nextRows, settlement }, row ? 'Đã lưu thay đổi.' : 'Đã thêm thông tin.', { strictRevision: true })
      } else await saveRow(row, candidate, row ? 'Đã lưu thay đổi.' : 'Đã thêm thông tin.')
    }}>
      {fields.map(field => expenses && field.name === 'payer' ? <Field key="payer" label="Người thanh toán"><select name="payerId" required defaultValue={defaultPayer}>
        <option value="" disabled>Chọn thành viên</option>{selectablePeople.map(person => <option key={person.id} value={person.id}>{person.name}{currentIds.has(person.id) ? '' : ' (đã rời chuyến đi)'}</option>)}
      </select></Field> : <TextField key={field.name} field={field} value={row?.[field.name]} />)}
      {expenses && <ParticipantPicker people={selectablePeople} choice={oldChoice} currentIds={currentIds} />}
      {expenses && <Field label={row?.bill ? 'Thay ảnh hóa đơn (không bắt buộc)' : 'Ảnh hóa đơn (không bắt buộc)'}>
        <input type="file" name="bill" accept={imageTypes} />
      </Field>}
      <CustomFields columns={columns} values={row?.values ?? {}} />
    </EditorForm>)
  }

  function inspectBill(row) {
    const title = row.bill ? 'Hóa đơn' : 'Thêm ảnh hóa đơn'
    modal.open(title, <>
      {row.bill && <Attachment image={row.bill} />}
      {editable && <EditorForm close={modal.close} submitLabel={row.bill ? 'Lưu ảnh thay thế' : 'Lưu hóa đơn'} onSave={async data => {
        const [file] = selectedFiles(data, 'bill')
        if (!file) throw new Error('Chọn ảnh hóa đơn.')
        const bill = await modal.upload(file)
        await saveRow(row, { ...row, bill }, row.bill ? 'Đã thay ảnh hóa đơn.' : 'Đã lưu hóa đơn.')
      }}>
        <Field label={row.bill ? 'Ảnh thay thế' : 'Ảnh hóa đơn'}><input type="file" name="bill" accept={imageTypes} required /></Field>
      </EditorForm>}
    </>, row.name)
  }

  function removeRow(row) {
    const label = row.name || row.pickup
    modal.open('Xóa dòng?', <EditorForm close={modal.close} submitLabel="Xóa dòng" onSave={() =>
      persist(rows.filter(item => item.id !== row.id), columns, 'Đã xóa dòng.')
    } />, `Bạn có muốn xóa “${label}” khỏi mục này?`)
  }

  function renderBill(row) {
    return row.bill || editable
      ? <button type="button" className="button button-small expense-bill" disabled={busy} onClick={() => inspectBill(row)} aria-label={`${row.bill ? 'Xem hóa đơn' : 'Tải hóa đơn'} cho ${row.name}`}>
        {row.bill ? 'Xem hóa đơn' : 'Tải hóa đơn'}
      </button>
      : '—'
  }

  function renderValue(row, field) {
    const value = row[field.name]
    if (((sectionId === 'transit' && field.name === 'pickup') || (sectionId === 'rentalVehicles' && field.name === 'location')) && value) {
      return <><span className="table-location">{value}</span><a className="map-link" href={mapUrl(value)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${value}`}><Icon name="pin" /> Xem bản đồ</a></>
    }
    if (field.type === 'date') return value ? formatDate(value) : '—'
    if (field.name === 'start') return <><time className="transport-time">{value}</time>{row.date && <span className="activity-note transport-date">{formatDate(row.date)}</span>}</>
    if (field.name === 'arrival') return <><span className="transport-time">{value || '—'}</span>{row.arrivalDate && <span className="activity-note transport-date">{formatDate(row.arrivalDate)}</span>}</>
    if (field.name === 'mode') return <span className="transport-mode">{value === 'Car' && <Icon name="transit" />}<strong className="activity-name">{transitModes[value] || '—'}</strong></span>
    if (field.name === 'phone') return value ? <span className="table-phone"><Icon name="phone" />{value}</span> : '—'
    if (field.name === 'name') return <>{sectionId === 'people' && value && <span className="member-initial" aria-hidden="true">{Array.from(value)[0].toLocaleUpperCase()}</span>}<strong className="activity-name">{value || (sectionId === 'transit' ? 'Chưa đặt tên' : '')}</strong></>
    if (field.name === 'amount') return formatMoney(value)
    return value || '—'
  }

  return <>
    <SectionHeading title={title} description={description} editable={editable} busy={busy || (expenses && expenseView === 'settlement' && !trip.people.length)} addLabel={expenses && expenseView === 'settlement' ? 'Thêm đóng góp' : addLabel} onAdd={() => expenses && expenseView === 'settlement' ? openContributionDialog({ trip, save, modal }) : openRow()} expense={expenses} icon={{ people: 'people', expenses: 'expenses', transit: 'transit', rentalVehicles: 'transit' }[sectionId]} />
    {sectionTabs}
    {expenses && <Fund trip={trip} editable={editable && !trip.settlement} busy={busy} save={save} modal={modal} onCreateContribution={setExpenseView ? () => setExpenseView('settlement') : undefined} />}
    {expenses && setExpenseView && <div className="transit-subtabs design-tabs expense-tabs" aria-label="Thông tin chi phí">
      <button type="button" className={`button button-small${expenseView === 'expenses' ? ' button-primary' : ''}`} aria-pressed={expenseView === 'expenses'} onClick={() => setExpenseView('expenses')}>Khoản chi</button>
      <button type="button" className={`button button-small${expenseView === 'settlement' ? ' button-primary' : ''}`} aria-pressed={expenseView === 'settlement'} onClick={() => setExpenseView('settlement')}>Đóng góp &amp; quyết toán</button>
    </div>}
    {expenses && expenseView === 'settlement' ? <SettlementPanel trip={trip} editable={editable} busy={busy} save={save} modal={modal} /> : <>
    {editable && <div className="column-toolbar">
      <ColumnControls columns={columns} rows={rows} editable={editable} busy={busy} modal={modal} menuLabel={expenses ? 'Tùy chọn bảng chi phí' : undefined}
        onChange={updateColumns} />
    </div>}
    {!mobileCards && <p className="mobile-table-cue">Vuốt ngang để xem thêm cột và thao tác ↔</p>}
    <div className={`table-scroll${mobileCards ? ' mobile-card-table' : ' mobile-scroll-table'}`} tabIndex={0} aria-label={`Bảng ${title}`}>
      <table className={tableClass} style={{ minWidth: baseWidth + columns.length * 160 }}>
        <thead><tr>
          {numbered && <th scope="col" className="row-number" aria-label="Thứ tự">#</th>}
          {tableFields.map(field => <Fragment key={field.name}><th scope="col"><ColumnLabel icon={fieldIcons[field.name] || 'custom'}>{field.label}</ColumnLabel></th>{expenses && field.name === 'payer' && <th scope="col"><ColumnLabel icon="people">Người tham gia</ColumnLabel></th>}</Fragment>)}
          {expenses && <th scope="col"><ColumnLabel icon="image">Hóa đơn</ColumnLabel></th>}
          <CustomHeaders columns={columns} editable={editable} busy={busy} modal={modal} onChange={updateColumns} />
          {editable && <th className="row-actions-heading" scope="col"><ColumnLabel icon="edit">Thao tác</ColumnLabel></th>}
        </tr></thead>
        {displayRows.length ? rowGroups.map((group, index) => <tbody key={expenses ? group.date : index}>
          {expenses && <tr className="expense-date-heading"><th scope="rowgroup" colSpan={columnCount}>{group.date ? formatDate(group.date) : 'Chưa có ngày'}</th></tr>}
          {group.rows.map((row, rowIndex) => <tr key={row.id} className={mobileCards ? 'mobile-card-row' : undefined}>
            {numbered && <td className="row-number">{rowIndex + 1}</td>}
            {tableFields.map((field, index) => <Fragment key={field.name}><td className={`${index === 0 && mobileCards ? 'mobile-card-main ' : ''}field-${field.name}`}>{renderValue(row, field)}
              {index === 0 && expenses && <div className="mobile-card-preview">{renderValue(row, tableFields[1])}</div>}
              {index === 0 && expenses && <div className="mobile-expense-payer">Thanh toán: {row.payer || '—'}</div>}
              {index === 0 && expenses && (row.bill || editable) && <div className="mobile-card-receipt">{renderBill(row)}</div>}
              {index === 0 && mobileCards && <MobileDetails className="mobile-card-details">{expenses && <summary>Xem chi tiết</summary>}<dl>
                {sectionId === 'transit' ? <>
                  {tableFields.slice(1).filter(item => item.name === 'mode').map(item => <div className="mobile-detail transit-mode-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                  {tableFields.filter(item => ['start', 'arrival'].includes(item.name)).map(item => <div className="mobile-detail transit-journey-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                  {tableFields.slice(1).filter(item => !['mode', 'start', 'arrival'].includes(item.name)).map(item => <div className={`mobile-detail transit-${item.name}-detail`} key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                </> : sectionId === 'rentalVehicles' ? <>
                  {tableFields.filter(item => ['pickupDate', 'returnDate'].includes(item.name)).map(item => <div className="mobile-detail rental-date-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                  {['location', 'phone'].map(name => tableFields.find(item => item.name === name)).filter(Boolean).map(item => <div className="mobile-detail rental-info-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                </> : tableFields.slice(1).filter(item => !expenses || !['date', 'amount'].includes(item.name)).map(item => <div className="mobile-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                {expenses && <div className="mobile-detail"><dt>Người tham gia</dt><dd>{expenseParticipantNames(trip, row.id).join(', ') || 'Chưa có thành viên'}</dd></div>}
                <MobileCustomDetails columns={columns} row={row} />
              </dl></MobileDetails>}
            </td>{expenses && field.name === 'payer' && <td><ParticipantSummary names={expenseParticipantNames(trip, row.id)} /></td>}</Fragment>)}
            {expenses && <td>{renderBill(row)}</td>}
            <CustomCells columns={columns} row={row} editable={editable} onEdit={() => openRow(row)} />
            {editable && <td className="row-action-cell"><SectionRowActions name={row.name || row.pickup || 'mục này'} editLabel={`Sửa ${row.name || row.pickup}`} busy={busy} onEdit={() => openRow(row)} onRemove={() => removeRow(row)} /></td>}
          </tr>)}
        </tbody>) : <tbody><tr><td colSpan={columnCount} className="empty-table-message">{editable ? 'Chưa có dữ liệu. Hãy thêm một dòng.' : 'Chưa có dữ liệu.'}</td></tr></tbody>}
      </table>
    </div>
    {expenses && <div className="expense-total" aria-live="polite">Tổng cộng <strong>{formatMoney(rows.reduce((sum, row) => sum + BigInt(row.amount), 0n))}</strong></div>}
    {sectionId === 'people' && <div className="work-footer"><span>Danh sách liên hệ của chuyến đi</span><span>{rows.length} thành viên</span></div>}
    </>}
  </>
}

function HotelSection({ trip, editable, user, busy, save, modal }) {
  const hotels = trip.hotels ?? []
  const columns = trip.columns?.hotel ?? []
  const votes = trip.votes ?? {}
  const { counts, highest, tied } = hotelTally(hotels, votes)

  function updateColumns(nextColumns, transformRow) {
    return save({ ...trip, hotels: hotels.map(transformRow), columns: { ...trip.columns, hotel: nextColumns } }, 'Đã cập nhật cột.')
  }

  function editHotel(hotel) {
    const editing = Boolean(hotel)
    modal.open(editing ? 'Sửa khách sạn' : 'Thêm khách sạn', <EditorForm close={modal.close} submitLabel={editing ? 'Lưu khách sạn' : 'Thêm khách sạn'} onSave={async data => {
      const { name, location, phone } = readFields(data, [nameField, { name: 'location', label: 'Địa điểm', required: true }, contactField])
      const photos = await Promise.all(selectedFiles(data, 'images').map(file => modal.upload(file)))
      const candidate = { ...hotel, id: hotel?.id ?? newId(), name, location, phone, photos: [...(hotel?.photos ?? []), ...photos], values: readCustomValues(data, columns) }
      const nextHotels = editing ? hotels.map(item => item.id === hotel.id ? candidate : item) : [...hotels, candidate]
      await save({ ...trip, hotels: nextHotels }, editing ? 'Đã lưu khách sạn.' : 'Đã thêm khách sạn.')
    }}>
      <Field label="Tên khách sạn"><input name="name" defaultValue={hotel?.name} required maxLength={120} /></Field>
      <Field label="Địa điểm"><input name="location" defaultValue={hotel?.location} required maxLength={160} /></Field>
      <Field label="Số điện thoại (không bắt buộc)"><input name="phone" type="tel" defaultValue={hotel?.phone} maxLength={40} /></Field>
      <Field label="Ảnh khách sạn (không bắt buộc)"><input name="images" type="file" accept={imageTypes} multiple /></Field>
      <CustomFields columns={columns} values={hotel?.values ?? {}} />
    </EditorForm>)
  }

  function addPhotos(hotel) {
    modal.open('Thêm ảnh', <EditorForm close={modal.close} submitLabel="Thêm ảnh" onSave={async data => {
      const files = selectedFiles(data, 'images')
      if (!files.length) throw new Error('Chọn ít nhất một ảnh.')
      const photos = await Promise.all(files.map(file => modal.upload(file)))
      const nextHotels = hotels.map(item => item.id === hotel.id ? { ...item, photos: [...item.photos, ...photos] } : item)
      await save({ ...trip, hotels: nextHotels }, 'Đã thêm ảnh khách sạn.')
    }}>
      <Field label="Ảnh khách sạn"><input type="file" name="images" accept={imageTypes} multiple required /></Field>
    </EditorForm>, hotel.name)
  }

  function removeHotel(hotel) {
    modal.open('Xóa lựa chọn khách sạn?', <EditorForm close={modal.close} submitLabel="Xóa khách sạn" onSave={() => {
      const nextVotes = Object.fromEntries(Object.entries(votes).filter(([, hotelId]) => hotelId !== hotel.id))
      return save({ ...trip, hotels: hotels.filter(item => item.id !== hotel.id), votes: nextVotes }, 'Đã xóa khách sạn.')
    }} />, `“${hotel.name}” sẽ bị xóa cùng ảnh và phiếu bình chọn.`)
  }

  function removePhoto(hotel, photo) {
    modal.open('Xóa ảnh khách sạn?', <EditorForm close={modal.close} submitLabel="Xóa ảnh" onSave={() => {
      const nextHotels = hotels.map(item => item.id === hotel.id ? { ...item, photos: (item.photos || []).filter(image => image.id !== photo.id) } : item)
      return save({ ...trip, hotels: nextHotels }, 'Đã xóa ảnh khách sạn.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại ảnh trước khi lưu.' })
    }} />, `Bạn có muốn xóa ảnh của “${hotel.name}”?`)
  }

  function voteFor(hotelId) {
    if (!editable || !user?.id || busy) return
    const alreadyVoted = votes[user.id] === hotelId
    const nextVotes = { ...votes }
    if (alreadyVoted) delete nextVotes[user.id]
    else nextVotes[user.id] = hotelId
    save({ ...trip, votes: nextVotes }, alreadyVoted ? 'Đã bỏ phiếu đã chọn.' : 'Đã lưu bình chọn.')
      .catch(error => modal.toast(error.message))
  }

  return <>
    <SectionHeading title="Lựa chọn khách sạn" icon="hotel" description="So sánh chỗ ở. Mỗi người có thể bình chọn cho một khách sạn."
      editable={editable} busy={busy} addLabel="Thêm khách sạn" onAdd={() => editHotel()} />
    {editable && <div className="column-toolbar">
      <ColumnControls columns={columns} editable={editable} busy={busy} modal={modal} onChange={updateColumns} />
    </div>}
    {hotels.length ? <div className="table-scroll mobile-card-table" tabIndex={0} aria-label="Bảng lựa chọn khách sạn">
      <table className="hotel-table" style={{ minWidth: 1000 + columns.length * 160 }}>
        <thead><tr><th scope="col" className="row-number" aria-label="Thứ tự">#</th><th scope="col"><ColumnLabel icon="hotel">Khách sạn</ColumnLabel></th><th scope="col"><ColumnLabel icon="pin">Địa điểm</ColumnLabel></th><th scope="col"><ColumnLabel icon="phone">Số điện thoại</ColumnLabel></th><th scope="col"><ColumnLabel icon="image">Ảnh</ColumnLabel></th><th scope="col"><ColumnLabel icon="people">Bình chọn</ColumnLabel></th><CustomHeaders columns={columns} editable={editable} busy={busy} modal={modal} onChange={updateColumns} />{editable && <th scope="col" className="row-actions-heading"><ColumnLabel icon="edit">Thao tác</ColumnLabel></th>}</tr></thead>
        <tbody>{hotels.map((hotel, index) => {
          const count = counts[hotel.id] ?? 0
          const leads = highest > 0 && count === highest
          const voted = user?.id && votes[user.id] === hotel.id
          return <tr key={hotel.id} className={`mobile-card-row${leads ? ' hotel-leading-row' : ''}`}>
            <td className="row-number">{index + 1}</td>
            <td className="mobile-card-main"><div className="hotel-name-title">{hotel.photos?.length > 0 && <button type="button" className="hotel-name-preview" aria-label={`Xem ảnh của ${hotel.name}`} onClick={() => modal.open(`Ảnh khách sạn ${hotel.name}`, <HotelPhotoViewer photos={hotel.photos} initialIndex={0} hotelName={hotel.name} onDelete={editable ? selected => removePhoto(hotel, selected) : undefined} busy={busy} />)}><SecureImage src={hotel.photos[0].url} alt="" loading="lazy" /></button>}<strong className="activity-name">{hotel.name}</strong></div>
              <div className="mobile-card-details"><dl>
                <div className="mobile-detail hotel-location-detail"><dt>Địa điểm</dt><dd><span>{hotel.location || '—'}</span>{hotel.location && <a className="map-link" href={mapUrl(hotel.location)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${hotel.name}`}><Icon name="pin" /> Xem bản đồ</a>}</dd></div>
                <div className="mobile-detail hotel-phone-detail"><dt>Số điện thoại</dt><dd>{hotel.phone || '—'}</dd></div>
                <div className="mobile-detail hotel-vote-detail"><dt>Bình chọn</dt><dd><span className="hotel-mobile-vote-count">{count} phiếu {leads && (tied ? 'Đồng hạng nhất' : 'Nhiều phiếu nhất')}</span>{editable && user?.id && <button className={`button button-small hotel-vote${voted ? ' button-primary' : ''}`} type="button" disabled={busy} aria-label={`${voted ? 'Bỏ phiếu đã chọn cho' : 'Bình chọn cho'} ${hotel.name}`} aria-pressed={Boolean(voted)} onClick={() => voteFor(hotel.id)}>{voted ? 'Bỏ phiếu đã chọn' : 'Bình chọn'}</button>}</dd></div>
                <MobileCustomDetails columns={columns} row={hotel} />
              </dl></div>
            </td>
            <td><span className="table-location">{hotel.location || '—'}</span>{hotel.location && <a className="map-link" href={mapUrl(hotel.location)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${hotel.name}`}><Icon name="pin" /> Xem bản đồ</a>}</td>
            <td>{hotel.phone || '—'}</td>
            <td className="hotel-photo-cell">
              <span className="mobile-photo-label">Ảnh</span>
              {hotel.photos?.length ? <div className="hotel-gallery">
                {hotel.photos.map((photo, index) => <div key={photo.id} className="hotel-photo-item"><button type="button" className="hotel-photo"
                  onClick={() => modal.open(`Ảnh khách sạn ${hotel.name}`, <HotelPhotoViewer photos={hotel.photos} initialIndex={index} hotelName={hotel.name} onDelete={editable ? selected => removePhoto(hotel, selected) : undefined} busy={busy} />)}>
                  <SecureImage src={photo.url} alt={`${hotel.name} · Ảnh ${index + 1}`} loading="lazy" />
                </button></div>)}
              </div> : <span className="hotel-photos-empty">Chưa có ảnh</span>}
              {editable && <button className="button button-small add-hotel-photos" type="button" disabled={busy}
                aria-label={`Thêm ảnh cho ${hotel.name}`} onClick={() => addPhotos(hotel)}><Icon name="add" />Thêm ảnh</button>}
            </td>
            <td><div className="hotel-vote-summary" aria-live="polite">
              <span className="vote-count">{count} phiếu</span>
              {leads && <span className="hotel-leader">{tied ? 'Đồng hạng nhất' : 'Nhiều phiếu nhất'}</span>}
              {editable && user?.id && <button className={`button button-small hotel-vote${voted ? ' button-primary' : ''}`} type="button"
                disabled={busy} aria-label={`${voted ? 'Bỏ phiếu đã chọn cho' : 'Bình chọn cho'} ${hotel.name}`}
                aria-pressed={Boolean(voted)} onClick={() => voteFor(hotel.id)}>{voted ? 'Bỏ phiếu đã chọn' : 'Bình chọn'}</button>}
            </div></td>
            <CustomCells columns={columns} row={hotel} editable={editable && !busy} onEdit={() => editHotel(hotel)} />
            {editable && <td className="row-action-cell"><SectionRowActions name={hotel.name} editLabel={`Sửa khách sạn ${hotel.name}`} busy={busy} onEdit={() => editHotel(hotel)} onRemove={() => removeHotel(hotel)} /></td>}
          </tr>
        })}</tbody>
      </table>
    </div> : <div className="blank-section hotel-empty"><h3>Chưa có lựa chọn khách sạn</h3></div>}
  </>
}

function TransitSection(props) {
  const [view, setView] = useState('transit')
  const tabs = <div className="transit-subtabs design-tabs transport-tabs" aria-label="Loại thông tin di chuyển">
      <button type="button" className={`button button-small${view === 'transit' ? ' button-primary' : ''}`} aria-pressed={view === 'transit'} onClick={() => setView('transit')}>Phương tiện</button>
      <button type="button" className={`button button-small${view === 'rentalVehicles' ? ' button-primary' : ''}`} aria-pressed={view === 'rentalVehicles'} onClick={() => setView('rentalVehicles')}>Xe thuê</button>
    </div>
  return <TableSection {...props} sectionId={view} sectionTabs={tabs} />
}

function ExpenseSection(props) {
  const [view, setView] = useState('expenses')
  return <TableSection {...props} expenseView={view} setExpenseView={setView} />
}

export default function Sections(props) {
  if (props.sectionId === 'expenses') return <ExpenseSection {...props} />
  if (props.sectionId === 'hotel') return <HotelSection {...props} />
  if (props.sectionId === 'transit') return <TransitSection {...props} />
  return <TableSection {...props} />
}
