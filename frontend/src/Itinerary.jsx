import Icon, { ColumnLabel } from './Icons.jsx'
import { Fragment, useState } from 'react';
import { addDate, formatDate, mapUrl, newId } from './model.js';
import {
  ColumnControls,
  CustomCells,
  CustomFields,
  CustomHeaders,
  EditorForm,
  Field,
  MobileCustomDetails,
  RemoveButton,
  readCustomValues,
} from './ui.jsx';

const periods = [
  ['Morning', 'Sáng'],
  ['Afternoon', 'Chiều'],
  ['Night', 'Tối'],
];
const periodNames = Object.fromEntries(periods);

function periodForTime(time) {
  if (!time || time < '12:00') return 'Morning';
  return time < '18:00' ? 'Afternoon' : 'Night';
}

function dayLabel(day, index) {
  return day.date ? `Ngày ${index + 1} · ${formatDate(day.date)}` : `Ngày ${index + 1}`;
}

export function DayGroup({ day, index, allDays, columnCount, children }) {
  return <tbody>
    {allDays && <tr className="itinerary-day-heading"><th scope="rowgroup" colSpan={columnCount}>
      <Icon name="itinerary" /> <span>Ngày {index + 1}</span>
      {day.date && <time dateTime={day.date}>{formatDate(day.date)}</time>}
    </th></tr>}
    {children}
  </tbody>
}

function ActivityForm({ days, dayId, activity, columns, hourly, onSave, close }) {
  return (
    <EditorForm onSave={onSave} close={close} submitLabel={activity ? 'Lưu hoạt động' : 'Thêm hoạt động'}>
      <Field label="Ngày">
        <select name="dayId" defaultValue={dayId} required>
          {days.map((day, index) => <option key={day.id} value={day.id}>{dayLabel(day, index)}</option>)}
        </select>
      </Field>
      <Field label="Hoạt động">
        <input name="name" defaultValue={activity?.name} required maxLength={120} />
      </Field>
      <Field label="Chi tiết hoạt động">
        <input name="detail" defaultValue={activity?.detail} maxLength={160} />
      </Field>
      <Field label="Địa điểm">
        <input name="location" defaultValue={activity?.location} maxLength={160} />
      </Field>
      <Field label="Liên kết Google Maps">
        <input
          name="map"
          type="url"
          defaultValue={activity?.map === mapUrl(activity?.location) ? '' : activity?.map}
        />
      </Field>
      {!hourly && (
        <Field label="Buổi">
          <select name="part" defaultValue={activity?.part || 'Morning'}>
            {periods.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </Field>
      )}
      <Field label="Giờ bắt đầu">
        <input name="time" type="time" defaultValue={activity?.time} />
      </Field>
      <Field label="Ghi chú">
        <textarea name="note" defaultValue={activity?.note} rows={3} />
      </Field>
      <CustomFields columns={columns} values={activity?.values || {}} />
    </EditorForm>
  );
}

export default function Itinerary({ trip, editable, busy, save, modal, sectionId = 'itinerary' }) {
  const days = trip.days;
  const columns = trip.columns[sectionId] || [];
  const activities = days.flatMap(day => day.activities);
  const hourly = trip.mode === 'hourly';
  const [selectedDay, setSelectedDay] = useState(() => days[0]?.id || 'all');
  const selectedIndex = days.findIndex(day => day.id === selectedDay);
  const effectiveIndex = selectedDay === 'all' ? -1 : Math.max(0, selectedIndex);
  const visibleDays = effectiveIndex < 0 ? days : days.slice(effectiveIndex, effectiveIndex + 1);

  const saveDays = (nextDays, message) => save({ ...trip, days: nextDays }, message);

  async function run(action) {
    if (busy) return;
    try {
      await action();
    } catch (error) {
      modal.toast(error?.message || 'Không thể cập nhật lịch trình.');
    }
  }

  function changeColumns(nextColumns, updateRow = row => row) {
    return save({
      ...trip,
      columns: { ...trip.columns, [sectionId]: nextColumns },
      days: days.map(day => ({ ...day, activities: day.activities.map(updateRow) })),
    }, 'Đã cập nhật cột.');
  }

  function editActivity(day, activity) {
    const availableDays = days.length ? days : [{ id: newId(), date: '', activities: [] }];

    async function submit(data) {
      const name = data.get('name').trim();
      const location = data.get('location').trim();
      const enteredMap = data.get('map').trim();
      const map = mapUrl(location, enteredMap) || '';
      if (!name) throw new Error('Nhập tên hoạt động.');
      if (enteredMap && !map) throw new Error('Nhập liên kết Google Maps hợp lệ.');

      const dayId = data.get('dayId');
      const time = data.get('time');
      const updated = {
        ...activity,
        id: activity?.id || newId(),
        name,
        detail: data.get('detail').trim(),
        location,
        map,
        time,
        part: data.get('part') || activity?.part || periodForTime(time),
        note: data.get('note').trim(),
        values: readCustomValues(data, columns),
      };
      const nextDays = availableDays.map(item => {
        if (item.id === dayId && item.id === day?.id && activity) {
          return { ...item, activities: item.activities.map(row => row.id === updated.id ? updated : row) };
        }
        if (item.id === dayId) return { ...item, activities: [...item.activities, updated] };
        if (activity && item.id === day?.id) {
          return { ...item, activities: item.activities.filter(row => row.id !== updated.id) };
        }
        return item;
      });
      await saveDays(nextDays, activity ? 'Đã lưu hoạt động.' : 'Đã thêm hoạt động.');
    }

    modal.open(
      activity ? 'Sửa hoạt động' : 'Thêm hoạt động',
      <ActivityForm
        days={availableDays}
        dayId={day?.id || availableDays[0].id}
        activity={activity}
        columns={columns}
        hourly={hourly}
        onSave={submit}
        close={modal.close}
      />,
    );
  }

  function deleteActivity(day, activity) {
    return run(() => saveDays(days.map(item => (
      item.id === day.id
        ? { ...item, activities: item.activities.filter(row => row.id !== activity.id) }
        : item
    )), 'Đã xóa hoạt động.'));
  }

  function addDay() {
    const lastDate = days.at(-1)?.date;
    const defaultDate = lastDate ? addDate(lastDate, 1) : '';
    modal.open(
      'Thêm ngày',
      <EditorForm close={modal.close} submitLabel="Thêm ngày" onSave={async data => {
        const day = { id: newId(), date: data.get('date'), activities: [] };
        await saveDays([...days, day], 'Đã thêm ngày.');
        setSelectedDay(day.id);
      }}>
        <Field label="Ngày (không bắt buộc)">
          <input name="date" type="date" max="9999-12-31" defaultValue={defaultDate || ''} />
        </Field>
      </EditorForm>,
    );
  }

  function openDaySettings() {
    modal.open(
      'Cài đặt ngày',
      <EditorForm close={modal.close} onSave={data => saveDays(
        days
          .filter(day => !data.has(`remove-${day.id}`))
          .map(day => ({ ...day, date: data.get(`date-${day.id}`) })),
        'Đã lưu cài đặt ngày.',
      )}>
        {days.map((day, index) => (
          <div key={day.id}>
            <Field label={`Ngày ${index + 1}`}>
              <input name={`date-${day.id}`} type="date" max="9999-12-31" defaultValue={day.date} />
            </Field>
            <label className="itinerary-remove-day">
              <input name={`remove-${day.id}`} type="checkbox" />
              Xóa ngày {index + 1} và các hoạt động trong ngày
            </label>
          </div>
        ))}
      </EditorForm>,
      'Bạn có thể đổi hoặc để trống ngày trên lịch. Khi lưu, các ngày được chọn để xóa sẽ mất toàn bộ hoạt động.',
    );
  }

  const columnProps = { columns, editable, busy, modal, onChange: changeColumns };
  const allDays = effectiveIndex < 0;
  const showBlock = hourly;
  const visibleColumnCount = 3 + Number(!hourly) + Number(showBlock) + columns.length + Number(editable);

  function renderDay(day, dayIndex) {
    const displayedActivities = hourly ? day.activities : [...day.activities].sort((a, b) => {
      const rank = activity => {
        const index = periods.findIndex(([id]) => id === (activity.part || periodForTime(activity.time)));
        return index < 0 ? periods.length : index;
      };
      return rank(a) - rank(b);
    });
    return (
      <DayGroup key={day.id} day={day} index={dayIndex} allDays={allDays} columnCount={visibleColumnCount}>
        {day.activities.length === 0 && (
          <tr>
            <td className="empty-table-message" colSpan={visibleColumnCount}>
              {editable ? (
                <button className="button button-small button-quiet" type="button" disabled={busy} onClick={() => editActivity(day)}>
                  <Icon name="add" /> Thêm hoạt động
                </button>
              ) : 'Chưa có hoạt động'}
            </td>
          </tr>
        )}
        {displayedActivities.map((activity, index) => {
          const part = activity.part || periodForTime(activity.time);
          const previous = displayedActivities[index - 1];
          const previousPart = previous && (previous.part || periodForTime(previous.time));
          const locationUrl = mapUrl(activity.location, activity.map);
          return (
            <Fragment key={activity.id}>
            {!hourly && part !== previousPart && <tr className="period-heading"><th scope="row" colSpan={visibleColumnCount}>{['Morning', 'Afternoon', 'Night'].includes(part) && <Icon name={part.toLowerCase()} className="period-icon" />}Buổi {periodNames[part]?.toLocaleLowerCase('vi-VN') || part}</th></tr>}
            <tr className="mobile-card-row">
              {showBlock && <td className="block-cell">
                {hourly
                  ? <span className="time-value">{activity.time || 'Chưa đặt giờ'}</span>
                  : <span className={`period ${part.toLowerCase()}`}>{periodNames[part]}</span>}
              </td>}
              <td className="mobile-card-main">
                <span className="itinerary-mobile-time">{activity.time || 'Chưa đặt giờ'}</span>
                {editable ? (
                  <button
                    className="activity-name cell-edit"
                    type="button"
                    aria-label={`Sửa hoạt động ${activity.name}`}
                    onClick={() => editActivity(day, activity)}
                    disabled={busy}
                  >
                    {activity.name}
                  </button>
                ) : <span className="activity-name">{activity.name}</span>}
                {activity.detail && <span className="activity-note">{activity.detail}</span>}
                <div className="itinerary-mobile-summary">
                  <div className="itinerary-mobile-location">
                    <Icon name="pin" />
                    <span className="itinerary-location-content">
                      <span>{activity.location || 'Chưa có địa điểm'}</span>
                      {locationUrl && <a className="map-link" href={locationUrl} target="_blank" rel="noreferrer" aria-label={`Bản đồ: ${activity.location || activity.name}`}>Xem bản đồ</a>}
                    </span>
                  </div>
                  {activity.note && <div className="itinerary-mobile-note">{activity.note}</div>}
                </div>
                {columns.length > 0 && <dl className="itinerary-mobile-fields"><MobileCustomDetails columns={columns} row={activity} /></dl>}
              </td>
              <td>
                <span className="location-value">{activity.location || '—'}</span>
                {locationUrl && (
                  <a
                    className="map-link"
                    href={locationUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Bản đồ: ${activity.location || activity.name}`}
                  >
                    <Icon name="pin" /> Bản đồ
                  </a>
                )}
              </td>
              {!hourly && <td className="time-value">{activity.time || '—'}</td>}
              <td className="notes-value">{activity.note || '—'}</td>
              <CustomCells columns={columns} row={activity} editable={editable && !busy} onEdit={() => editActivity(day, activity)} />
              {editable && (
                <td className="row-action-cell">
                  <div className="section-row-actions itinerary-desktop-actions">
                    <button className="button button-small" type="button" disabled={busy} aria-label={`Sửa hoạt động ${activity.name}`} onClick={() => editActivity(day, activity)}><Icon name="edit" /></button>
                    <RemoveButton label={`Xóa hoạt động ${activity.name}`} disabled={busy} onClick={() => deleteActivity(day, activity)} />
                  </div>
                  <details className="activity-actions-more" onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
                  }} onKeyDown={event => {
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      event.currentTarget.open = false
                      event.currentTarget.querySelector('summary')?.focus()
                    }
                  }}>
                    <summary className="button more-button" aria-label={`Tùy chọn hoạt động ${activity.name}`} title="Tùy chọn hoạt động"><Icon name="caretSquare" /></summary>
                    <div className="activity-actions-menu" onClick={event => {
                      if (event.target.closest('button')) event.currentTarget.parentElement.open = false
                    }}>
                      <button className="button button-small" type="button" disabled={busy} onClick={() => editActivity(day, activity)}><Icon name="edit" />Sửa hoạt động</button>
                      <button className="button button-small" type="button" disabled={busy} onClick={() => deleteActivity(day, activity)}><Icon name="delete" />Xóa hoạt động</button>
                    </div>
                  </details>
                </td>
              )}
            </tr>
            </Fragment>
          );
        })}
      </DayGroup>
    );
  }

  return (
    <>
      <div className="work-heading">
        <div>
          <h2 className="work-title">Kế hoạch từng ngày</h2>
          <p className="work-subtitle">Cả nhóm có thể bổ sung và điều chỉnh lịch trình khi cần.</p>
        </div>
        {editable && (
          <div className="heading-actions">
            <button className="button button-small" type="button" disabled={busy} onClick={addDay}>
              <Icon name="add" /> Thêm ngày
            </button>
            <button className="button button-small day-settings-button" type="button" disabled={busy || !days.length} onClick={openDaySettings}>Cài đặt ngày</button>
            <button className="button button-primary button-small" type="button" disabled={busy} onClick={() => editActivity(days[effectiveIndex < 0 ? 0 : effectiveIndex])}>
              <Icon name="add" />Thêm hoạt động
            </button>
          </div>
        )}
      </div>

      <div className="table-tools">
        <div className="table-tools-left">
          {days.length ? <div className="day-navigation" aria-label="Chọn ngày lịch trình">
            <div className="day-stepper">
            <button className="button button-small day-arrow" type="button" aria-label="Ngày trước" disabled={effectiveIndex <= 0} onClick={() => setSelectedDay(days[effectiveIndex - 1].id)}>‹</button>
            <span className="day-current" aria-live="polite">{effectiveIndex < 0 ? 'Tất cả ngày' : <>{`Ngày ${effectiveIndex + 1}`}{days[effectiveIndex]?.date && <small>{formatDate(days[effectiveIndex].date)}</small>}</>}</span>
            <button className="button button-small day-arrow" type="button" aria-label="Ngày tiếp theo" disabled={effectiveIndex < 0 || effectiveIndex >= days.length - 1} onClick={() => setSelectedDay(days[effectiveIndex + 1].id)}>›</button>
            </div>
            <button className="button button-small" type="button" aria-pressed={effectiveIndex < 0} onClick={() => setSelectedDay(effectiveIndex < 0 ? days[0].id : 'all')}>{effectiveIndex < 0 ? 'Chọn ngày đầu' : 'Tất cả ngày'}</button>
          </div> : <span className="day-range">Chưa có ngày</span>}
          <div className="schedule-toggle" role="group" aria-label="Kiểu lịch trình">
            {[['parts', 'Theo buổi'], ['hourly', 'Theo giờ']].map(([mode, name]) => (
              <button
                key={mode}
                type="button"
                className={trip.mode === mode ? 'active' : ''}
                aria-pressed={trip.mode === mode}
                disabled={!editable}
                aria-disabled={busy || !editable}
                onClick={() => editable && mode !== trip.mode && run(() => save({ ...trip, mode }, 'Đã lưu kiểu lịch trình.'))}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        <ColumnControls {...columnProps} rows={activities} menuOnly mobileExtra={{ label: 'Cài đặt ngày', disabled: busy || !days.length, onClick: openDaySettings }} />
      </div>

      <div className="table-scroll mobile-card-table" tabIndex={0} aria-label="Bảng lịch trình có thể cuộn ngang">
        <table className={`itinerary-table single-day${hourly ? ' hourly' : ''}`}>
          <colgroup>
            {showBlock && <col className="block-col" />}
            <col className="activity-col" />
            <col className="location-col" />
            {!hourly && <col className="time-col" />}
            <col className="notes-col" />
            {columns.map(column => <col key={column.id} style={{ width: 190 }} />)}
            {editable && <col style={{ width: 120 }} />}
          </colgroup>
          <thead>
            <tr>
              {showBlock && <th scope="col" className="sticky-block"><ColumnLabel icon={hourly ? 'clock' : 'itinerary'}>{hourly ? 'Giờ bắt đầu' : 'Lịch'}</ColumnLabel></th>}
              <th scope="col"><ColumnLabel icon="itinerary">Hoạt động</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="pin">Địa điểm</ColumnLabel></th>
              {!hourly && <th scope="col"><ColumnLabel icon="clock">Giờ bắt đầu</ColumnLabel></th>}
              <th scope="col"><ColumnLabel icon="custom">Ghi chú</ColumnLabel></th>
              <CustomHeaders {...columnProps} />
              {editable && <th scope="col" className="row-actions-heading"><ColumnLabel icon="edit">Thao tác</ColumnLabel></th>}
            </tr>
          </thead>
          {visibleDays.map(day => renderDay(day, days.indexOf(day)))}
          {!days.length && (
            <tbody><tr><td className="empty-table-message" colSpan={visibleColumnCount}>Chưa có ngày trong lịch trình.</td></tr></tbody>
          )}
        </table>
      </div>

      <div className="work-footer">
        <span className="desktop-table-hint">Cuộn ngang để xem thêm cột</span>
        <span className="mobile-table-hint">Cuộn ngang để xem thêm cột</span>
      </div>
    </>
  );
}
