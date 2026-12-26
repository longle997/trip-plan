import Icon, { ColumnLabel } from './Icons.jsx'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDate, dayPinState, dayRouteChips, formatDate, formatMoney, hotelPin, mapUrl, newId, readPlacePin } from './model.js';
import PlacePicker from './PlacePicker.jsx';
import NumberInput from './NumberInput.jsx';
import { activitySpendTotal, expensesForActivity, syncActivityExpense, unlinkActivityExpenses } from './activityExpense.js';
import {
  effectiveTripTimeZone,
  initialSelectedDayId,
  isHomNayDay,
  isPastActivity,
  msUntilNextMidnightInTimeZone,
  rememberSelectedDay,
} from './itineraryDay.js';
import { getDayJourney, getDayWeather, searchPlaces } from './service.js';
import { DEFAULT_JOURNEY_MODE, JOURNEY_MODES, dayStops, formatKm, hotelSearchQuery, journeyMode, loadDayJourney, peekJourneyKm, pinCacheKey, resolveHotelPin } from './journey.js';
import { firstLocation, loadDayWeather, tripCity, weatherForActivity, weatherForPeriod, weatherSummary } from './weather.js';
import {
  ColumnControls,
  CustomCells,
  CustomFields,
  CustomHeaders,
  EditorForm,
  Field,
  FieldGroup,
  ImportTrigger,
  MobileCustomDetails,
  RowMoreMenu,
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

export function JourneyChip({ dayIndex, km, className }) {
  const label = formatKm(km)
  if (!label) return null
  const dayNumber = dayIndex + 1
  return (
    <p
      className={['journey-chip', className].filter(Boolean).join(' ')}
      role="status"
      aria-label={`Tổng quãng đường ngày ${dayNumber}: ${label}`}
    >
      Tổng {label}
    </p>
  )
}

export function JourneyModeSwitch({ value, onChange }) {
  const mode = journeyMode(value)
  return (
    <div className="journey-mode" role="radiogroup" aria-label="Phương tiện đo quãng đường">
      {JOURNEY_MODES.map(item => (
        <button
          key={item.id}
          type="button"
          role="radio"
          aria-label={item.label}
          aria-checked={mode === item.id}
          aria-pressed={mode === item.id}
          onClick={() => onChange?.(item.id)}
        >
          <Icon name={item.icon} />
        </button>
      ))}
    </div>
  )
}

export function RouteChips({ chips, className }) {
  if (!chips?.length) return null
  return (
    <div className={['route-chips', chips.length > 1 ? 'route-chips-split' : '', className].filter(Boolean).join(' ')}>
      {chips.map(chip => (
        <a
          key={chip.key}
          className="map-link route-chip"
          href={chip.href}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="route" /> {chip.label}
        </a>
      ))}
    </div>
  )
}

export function DayRouteTools({ chips, dayIndex, km, className, mode, onModeChange }) {
  const showMode = typeof onModeChange === 'function' && Boolean(chips?.length)
  if (!chips?.length && !formatKm(km)) return null
  return (
    <div className={['day-route-tools', chips?.length > 1 ? 'day-route-tools-split' : '', className].filter(Boolean).join(' ')}>
      <RouteChips chips={chips} />
      <div className="day-route-meter">
        <JourneyChip dayIndex={dayIndex} km={km} />
        {showMode && <JourneyModeSwitch value={mode} onChange={onModeChange} />}
      </div>
    </div>
  )
}

export function DayGroup({ day, index, allDays, columnCount, journeyKm, routeChips, children, mode, onModeChange }) {
  const showTools = allDays && (routeChips?.length || formatKm(journeyKm))
  return <tbody>
    {allDays && <tr className="itinerary-day-heading"><th scope="rowgroup" colSpan={columnCount}>
      <Icon name="itinerary" /> <span>Ngày {index + 1}</span>
      {day.date && <time dateTime={day.date}>{formatDate(day.date)}</time>}
    </th></tr>}
    {showTools && (
      <tr className="journey-day-row"><th scope="rowgroup" colSpan={columnCount}>
        <DayRouteTools chips={routeChips} dayIndex={index} km={journeyKm} mode={mode} onModeChange={onModeChange} />
      </th></tr>
    )}
    {children}
  </tbody>
}

function ParticipantPicker({ people, choice, currentIds }) {
  const [mode, setMode] = useState(choice?.mode || 'all')
  return <>
    <Field label="Người tham gia">
      <select name="participantMode" value={mode} onChange={event => setMode(event.target.value)}>
        <option value="all">Tất cả thành viên</option>
        <option value="selected">Chọn thành viên</option>
      </select>
    </Field>
    {mode === 'selected' && <fieldset className="participant-choices">
      <legend>Chọn ít nhất một người</legend>
      {people.map(person => <label key={person.id}>
        <input type="checkbox" name="participantIds" value={person.id} defaultChecked={choice?.participantIds?.includes(person.id) || false} />
        {person.name}{currentIds.has(person.id) ? '' : ' (đã rời chuyến đi)'}
      </label>)}
    </fieldset>}
  </>
}

export function ActivityForm({ days, dayId, activity, draftName, columns, hourly, people = [], currentIds, linkedExpense, participantChoice, city = '', onSave, close }) {
  const payerMatches = people.filter(person => person.name === linkedExpense?.payer)
  const defaultPayer = participantChoice?.payerId || (payerMatches.length === 1 ? payerMatches[0].id : '')
  const memberIds = currentIds || new Set(people.map(person => person.id))
  return (
    <EditorForm onSave={onSave} close={close} submitLabel={activity ? 'Lưu hoạt động' : 'Thêm hoạt động'}>
      <FieldGroup title="KHI NÀO">
        <Field label="Ngày" required>
          <select name="dayId" defaultValue={dayId} required>
            {days.map((day, index) => <option key={day.id} value={day.id}>{dayLabel(day, index)}</option>)}
          </select>
        </Field>
        {!hourly && (
          <Field label="Buổi">
            <select name="part" defaultValue={activity?.part || 'Morning'}>
              {periods.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Giờ bắt đầu" optional>
          <input name="time" type="time" defaultValue={activity?.time} />
        </Field>
      </FieldGroup>
      <FieldGroup>
        <Field label="Địa điểm" optional>
          <PlacePicker
            defaultValue={activity?.location}
            defaultMap={activity?.map}
            defaultLat={activity?.lat}
            defaultLng={activity?.lng}
            city={city}
          />
        </Field>
      </FieldGroup>
      <FieldGroup title="LÀM GÌ">
        <Field label="Hoạt động" required>
          <input name="name" defaultValue={activity?.name || draftName || ''} required maxLength={120} />
        </Field>
        <Field label="Ghi chú" optional>
          <textarea name="note" defaultValue={activity?.note} rows={3} />
        </Field>
      </FieldGroup>
      <FieldGroup>
        <Field label="Số tiền (VND)" optional>
          <NumberInput name="amount" defaultValue={linkedExpense?.amount ?? ''} />
        </Field>
        <Field label="Người thanh toán" optional>
          <select name="payerId" defaultValue={defaultPayer}>
            <option value="">Chọn thành viên</option>
            {people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </Field>
        <ParticipantPicker people={people} choice={participantChoice} currentIds={memberIds} />
      </FieldGroup>
      <CustomFields columns={columns} values={activity?.values || {}} city={city} />
    </EditorForm>
  );
}

export function openActivityEditor({
  trip,
  sectionId = 'itinerary',
  modal,
  save,
  day,
  activity,
  draftName,
  onCreated,
}) {
  const days = trip.days;
  const columns = trip.columns[sectionId] || [];
  const availableDays = days.length ? days : [{ id: newId(), date: '', activities: [] }];
  const linkedExpense = expensesForActivity(trip.expenses, activity?.id)[0];
  const oldChoice = trip.settlement?.expenses?.[linkedExpense?.id];
  const currentIds = new Set((trip.people || []).map(person => person.id));
  const historical = (trip.settlement?.people || []).filter(person => !currentIds.has(person.id) && (oldChoice?.participantIds?.includes(person.id) || oldChoice?.payerId === person.id));
  const selectablePeople = [...(trip.people || []), ...historical];
  const editing = Boolean(activity?.id);

  async function submit(data) {
    const name = data.get('name').trim();
    const location = data.get('location').trim();
    if (!name) throw new Error('Nhập tên hoạt động.');

    const dayId = data.get('dayId');
    const time = data.get('time');
    const pin = readPlacePin(data, activity)
    const updated = {
      ...activity,
      id: activity?.id || newId(),
      name,
      detail: '',
      location: pin.name || location,
      map: pin.map || '',
      lat: pin.lat,
      lng: pin.lng,
      time,
      part: data.get('part') || activity?.part || periodForTime(time),
      note: data.get('note').trim(),
      values: readCustomValues(data, columns),
    };
    const nextDays = availableDays.map(item => {
      if (item.id === dayId && item.id === day?.id && editing) {
        return { ...item, activities: item.activities.map(row => row.id === updated.id ? updated : row) };
      }
      if (item.id === dayId) return { ...item, activities: [...item.activities, updated] };
      if (editing && item.id === day?.id) {
        return { ...item, activities: item.activities.filter(row => row.id !== updated.id) };
      }
      return item;
    });
    const targetDay = nextDays.find(item => item.id === dayId);
    const nextTrip = syncActivityExpense({ ...trip, days: nextDays }, {
      activityId: updated.id,
      name,
      date: targetDay?.date || '',
      time,
      amountText: data.get('amount'),
      payerId: data.get('payerId'),
      participantMode: data.get('participantMode'),
      participantIds: data.getAll('participantIds'),
      members: selectablePeople,
    });
    await save(nextTrip, editing ? 'Đã lưu hoạt động.' : 'Đã thêm hoạt động.', nextTrip.settlement ? { strictRevision: true } : undefined);
    if (!editing) onCreated?.(updated.id);
  }

  modal.open(
    editing ? 'Sửa hoạt động' : 'Thêm hoạt động',
    <ActivityForm
      days={availableDays}
      dayId={day?.id || availableDays[0].id}
      activity={activity}
      draftName={draftName}
      city={tripCity(trip)}
      columns={columns}
      hourly={trip.mode === 'hourly'}
      people={selectablePeople}
      currentIds={currentIds}
      linkedExpense={linkedExpense}
      participantChoice={oldChoice}
      onSave={submit}
      close={modal.close}
    />,
  );
}

function WeatherHint({ slot, className }) {
  const text = weatherSummary(slot)
  if (!text) return null
  const glyph = slot.icon === 'sun' ? 'afternoon' : 'cloud'
  return <span className={className} aria-label={`Thời tiết ${text}`}><Icon name={glyph} className="weather-glyph" />{text}</span>
}

function NoteDisclosure({ note, className }) {
  if (!note) return <div className={className}>—</div>
  return (
    <details className={['itinerary-note-disclosure', className].filter(Boolean).join(' ')}>
      <summary>
        <span>Ghi chú</span>
        <span className="note-toggle"><Icon name="caretSquare" /></span>
      </summary>
      <span>{note}</span>
    </details>
  )
}

function MoreDisclosure({ note, spend }) {
  const [open, setOpen] = useState(false)
  if (!note && spend <= 0) return null
  return (
    <>
      <button
        type="button"
        className={['itinerary-more-disclosure', open ? 'is-open' : ''].filter(Boolean).join(' ')}
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <span>Xem thêm</span>
        <span className="note-toggle"><Icon name="caretSquare" /></span>
      </button>
      <div className="itinerary-more-body" hidden={!open}>
        {note ? <div>Ghi chú · {note}</div> : null}
        {spend > 0 ? <div>Chi phí · {formatMoney(spend)}</div> : null}
      </div>
    </>
  )
}

export default function Itinerary({ trip, editable, busy, save, modal, importDraft, sectionId = 'itinerary' }) {
  const days = trip.days;
  const columns = trip.columns[sectionId] || [];
  const activities = days.flatMap(day => day.activities);
  const [layout, setLayout] = useState(() => ({ tripId: trip.id, mode: trip.mode }));
  const displayMode = layout.tripId === trip.id ? layout.mode : trip.mode;
  const hourly = displayMode === 'hourly';
  const [selectedDay, setSelectedDay] = useState(() => initialSelectedDayId(days, { tripId: trip.id }));
  const [dayTripId, setDayTripId] = useState(trip.id);
  if (dayTripId !== trip.id) {
    setDayTripId(trip.id);
    setSelectedDay(initialSelectedDayId(days, { tripId: trip.id }));
  }
  const [newActivityId, setNewActivityId] = useState(null);
  const [weatherByDay, setWeatherByDay] = useState({});
  const [journeyByDay, setJourneyByDay] = useState({});
  const [journeyProfile, setJourneyProfile] = useState(DEFAULT_JOURNEY_MODE);
  const [resolvedHotel, setResolvedHotel] = useState(() => hotelPin(trip.hotels));
  const [, setTripDayTick] = useState(0);
  const tableRef = useRef(null);
  const dayStripRef = useRef(null);
  const previousView = useRef({ selectedDay, displayMode });
  useEffect(() => {
    rememberSelectedDay(trip.id, selectedDay);
  }, [trip.id, selectedDay]);
  useEffect(() => {
    const zone = effectiveTripTimeZone(trip);
    let timer
    const schedule = () => {
      timer = window.setTimeout(() => {
        setTripDayTick(value => value + 1);
        schedule();
      }, msUntilNextMidnightInTimeZone(zone));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [trip.id, trip.timeZone]);
  useLayoutEffect(() => {
    const previous = previousView.current;
    previousView.current = { selectedDay, displayMode };
    if (previous.selectedDay === selectedDay && previous.displayMode === displayMode) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const table = tableRef.current;
    if (!table?.animate) return;
    table.getAnimations().forEach(animation => animation.cancel());
    table.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 180,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards',
    });
  }, [selectedDay, displayMode]);
  useEffect(() => {
    if (!newActivityId) return undefined;
    const day = days.find(item => item.activities.some(row => row.id === newActivityId));
    const shownDay = days.find(item => item.id === selectedDay) || days[0];
    if (!day || (selectedDay !== 'all' && shownDay?.id !== day.id)) return undefined;
    const timer = window.setTimeout(() => setNewActivityId(null), 800);
    return () => window.clearTimeout(timer);
  }, [newActivityId, selectedDay, days]);
  const selectedIndex = days.findIndex(day => day.id === selectedDay);
  const effectiveIndex = selectedDay === 'all' ? -1 : Math.max(0, selectedIndex);
  const visibleDays = effectiveIndex < 0 ? days : days.slice(effectiveIndex, effectiveIndex + 1);
  const city = tripCity(trip);
  const hotels = trip.hotels;
  const storedHotel = hotelPin(hotels);
  const hotelQuery = hotelSearchQuery(hotels);
  const hotelOrigin = storedHotel || resolvedHotel;
  const weatherKey = visibleDays.map(day => `${day.id}:${day.date}:${firstLocation(day.activities)}:${city}`).join('|');
  const journeyKey = `${trip.id}||${journeyMode(journeyProfile)}||${pinCacheKey(hotelOrigin ? [hotelOrigin] : [])}||${visibleDays.map(day => `${day.id}:${pinCacheKey(dayStops(day, hotels, hotelOrigin))}`).join('||')}`;
  useEffect(() => {
    let cancelled = false;
    if (storedHotel) {
      setResolvedHotel(storedHotel);
      return undefined;
    }
    resolveHotelPin(hotels, city, searchPlaces).then(pin => {
      if (!cancelled) setResolvedHotel(pin);
    });
    return () => { cancelled = true; };
  }, [city, hotelQuery, pinCacheKey(storedHotel ? [storedHotel] : [])]);
  useEffect(() => {
    let cancelled = false;
    const jobs = visibleDays
      .filter(day => day.date && firstLocation(day.activities))
      .map(async day => [day.id, await loadDayWeather(getDayWeather, day.date, firstLocation(day.activities), city)]);
    Promise.all(jobs).then(entries => {
      if (cancelled) return;
      setWeatherByDay(Object.fromEntries(entries.filter(([, body]) => body)));
    }).catch(() => {
      if (!cancelled) setWeatherByDay({});
    });
    return () => { cancelled = true; };
  }, [weatherKey]);
  useEffect(() => {
    let cancelled = false;
    const mode = journeyMode(journeyProfile);
    const cached = {};
    const jobs = visibleDays.map(day => {
      const pins = dayStops(day, hotels, hotelOrigin);
      const meta = { tripId: trip.id, dayId: day.id };
      const hit = peekJourneyKm(pins, mode, meta);
      if (hit != null) cached[day.id] = hit;
      return loadDayJourney(getDayJourney, pins, mode, meta).then(km => [day.id, km]);
    });
    setJourneyByDay(cached);
    Promise.all(jobs).then(entries => {
      if (cancelled) return;
      setJourneyByDay(Object.fromEntries(entries.filter(([, km]) => km != null)));
    }).catch(() => {
      if (!cancelled) setJourneyByDay({});
    });
    return () => { cancelled = true; };
  }, [journeyKey]);
  useLayoutEffect(() => {
    const centerSelected = () => {
      const strip = dayStripRef.current;
      const selected = strip?.querySelector('[aria-pressed="true"]');
      if (!strip || !selected || !strip.clientWidth) return;
      const viewport = strip.getBoundingClientRect();
      const button = selected.getBoundingClientRect();
      strip.scrollLeft += (button.left + button.right - viewport.left - viewport.right) / 2;
    };
    centerSelected();
    window.addEventListener('resize', centerSelected);
    return () => window.removeEventListener('resize', centerSelected);
  }, [effectiveIndex, selectedDay, days.length]);

  const saveDays = (nextDays, message) => save({ ...trip, days: nextDays }, message);

  function changeColumns(nextColumns, updateRow = row => row) {
    return save({
      ...trip,
      columns: { ...trip.columns, [sectionId]: nextColumns },
      days: days.map(day => ({ ...day, activities: day.activities.map(updateRow) })),
    }, 'Đã cập nhật cột.');
  }

  function editActivity(day, activity, draftName) {
    openActivityEditor({
      trip,
      sectionId,
      modal,
      save,
      day,
      activity,
      draftName,
      onCreated: id => setNewActivityId(id),
    })
  }

  function deleteActivity(day, activity) {
    modal.open('Xóa hoạt động?', <EditorForm close={modal.close} submitLabel="Xóa hoạt động" onSave={() =>
      save(unlinkActivityExpenses({
        ...trip,
        days: days.map(item => (
          item.id === day.id
            ? { ...item, activities: item.activities.filter(row => row.id !== activity.id) }
            : item
        )),
      }, activity.id), 'Đã xóa hoạt động.')
    } />, `Bạn có muốn xóa “${activity.name}” khỏi lịch trình?`);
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
        <Field label="Ngày" optional>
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
  const visibleColumnCount = 5 + columns.length + Number(editable);
  const selectedDayModel = !allDays && visibleDays[0] ? visibleDays[0] : null
  const selectedDayIndex = selectedDayModel ? days.indexOf(selectedDayModel) : -1
  const selectedPinState = selectedDayModel ? dayPinState(selectedDayModel, hotels, hotelOrigin) : { pins: [], hotelPinned: false }

  function renderDay(day, dayIndex) {
    const pinState = dayPinState(day, hotels, hotelOrigin)
    const routeChips = dayRouteChips(pinState.pins, { hotelPinned: pinState.hotelPinned, dayNumber: dayIndex + 1 })
    const displayedActivities = hourly ? day.activities : [...day.activities].sort((a, b) => {
      const rank = activity => {
        const index = periods.findIndex(([id]) => id === (activity.part || periodForTime(activity.time)));
        return index < 0 ? periods.length : index;
      };
      return rank(a) - rank(b);
    });
    return (
      <DayGroup key={day.id} day={day} index={dayIndex} allDays={allDays} columnCount={visibleColumnCount} journeyKm={journeyByDay[day.id]} routeChips={routeChips} mode={journeyProfile} onModeChange={setJourneyProfile}>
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
          const spend = activitySpendTotal(trip.expenses, activity.id);
          const showMore = Boolean(activity.note) || spend > 0;
          const dayHours = weatherByDay[day.id]?.hours;
          const periodWeather = !hourly ? weatherForPeriod(dayHours, part, activity.time) : null;
          const activityWeather = hourly ? weatherForActivity(dayHours, activity.time) : null;
          return (
            <Fragment key={activity.id}>
            {!hourly && part !== previousPart && <tr className="period-heading"><th scope="row" colSpan={visibleColumnCount}><div className="period-heading-row"><span className="period-heading-main">{['Morning', 'Afternoon', 'Night'].includes(part) && <Icon name={part.toLowerCase()} className="period-icon" />}Buổi {periodNames[part]?.toLocaleLowerCase('vi-VN') || part}</span><WeatherHint slot={periodWeather} className="period-weather" /></div></th></tr>}
            <tr className={`mobile-card-row${isPastActivity(day.date, activity.time) ? ' activity-past' : ''}${newActivityId === activity.id ? ' motion-new-row' : ''}`}>
              <td className="itinerary-desktop-time"><span className="time-value">{activity.time || '—'}</span></td>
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
                <div className="itinerary-mobile-summary">
                  <div className="itinerary-mobile-location">
                    <Icon name="pin" />
                    <span className="itinerary-location-content">
                      <span className="itinerary-location-line">
                        <span title={activity.location || undefined}>{activity.location || 'Chưa có địa điểm'}</span>
                        <WeatherHint slot={activityWeather} className="activity-weather" />
                      </span>
                      {spend > 0 && <span className="itinerary-mobile-amount">{formatMoney(spend)}</span>}
                    </span>
                  </div>
                </div>
                {(locationUrl || activity.note || spend > 0) && <div className="itinerary-mobile-actions">
                  <div className="itinerary-mobile-chips">
                    {locationUrl && <a className="map-link" href={locationUrl} target="_blank" rel="noreferrer" aria-label={`Bản đồ: ${activity.location || activity.name}`}><Icon name="pin" /> Xem bản đồ</a>}
                    {showMore && <MoreDisclosure note={activity.note} spend={spend} />}
                  </div>
                </div>}
                {columns.length > 0 && <dl className="itinerary-mobile-fields"><MobileCustomDetails columns={columns} row={activity} /></dl>}
              </td>
              <td className="itinerary-desktop-location">
                <span className="location-value" title={activity.location || undefined}>{activity.location || '—'}</span>
                <WeatherHint slot={activityWeather} className="activity-weather" />
                {locationUrl && (
                  <a
                    className="map-link"
                    href={locationUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Bản đồ: ${activity.location || activity.name}`}
                  >
                    <Icon name="pin" /> Xem bản đồ
                  </a>
                )}
              </td>
              <td className="itinerary-desktop-amount">{spend > 0 ? formatMoney(spend) : '—'}</td>
              <td className="notes-value">{activity.note ? <NoteDisclosure note={activity.note} /> : '—'}</td>
              <CustomCells columns={columns} row={activity} editable={editable && !busy} onEdit={() => editActivity(day, activity)} />
              {editable && (
                <td className="row-action-cell">
                  <div className="section-row-actions itinerary-desktop-actions">
                    <button className="button button-small" type="button" disabled={busy} aria-label={`Sửa hoạt động ${activity.name}`} onClick={() => editActivity(day, activity)}><Icon name="edit" /></button>
                    <RemoveButton label={`Xóa hoạt động ${activity.name}`} disabled={busy} onClick={() => deleteActivity(day, activity)} />
                  </div>
                  <RowMoreMenu label={`Tùy chọn hoạt động ${activity.name}`} title="Tùy chọn hoạt động">
                      <button className="button button-small" type="button" disabled={busy} onClick={() => editActivity(day, activity)}><Icon name="edit" />Sửa hoạt động</button>
                      <button className="button button-small" type="button" disabled={busy} onClick={() => deleteActivity(day, activity)}><Icon name="delete" />Xóa hoạt động</button>
                  </RowMoreMenu>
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
      {editable && <ImportTrigger draft={importDraft} category="activity" onImport={name => editActivity(days[0], null, name)} />}
      <div className="work-heading">
        <div>
          <h2 className="work-title">Kế hoạch từng ngày</h2>
          <p className="work-subtitle">Cả nhóm có thể bổ sung và điều chỉnh lịch trình khi cần.</p>
        </div>
        {editable && (
          <div className="heading-actions sticky-add">
            <button className="button button-small day-settings-button" type="button" disabled={busy || !days.length} onClick={openDaySettings}>Cài đặt ngày</button>
            <button className="button button-small" type="button" disabled={busy} onClick={addDay}>
              <Icon name="add" /> Thêm ngày
            </button>
            <button className="button button-primary button-small" type="button" disabled={busy} onClick={() => editActivity(days[effectiveIndex < 0 ? 0 : effectiveIndex])}>
              <Icon name="add" />Thêm hoạt động
            </button>
          </div>
        )}
      </div>

      {selectedDayModel && (
        <DayRouteTools
          className="day-route-tools-selected"
          chips={dayRouteChips(selectedPinState.pins, { hotelPinned: selectedPinState.hotelPinned, dayNumber: selectedDayIndex + 1 })}
          dayIndex={selectedDayIndex}
          km={journeyByDay[selectedDayModel.id]}
          mode={journeyProfile}
          onModeChange={selectedPinState.pins.length >= 2 ? setJourneyProfile : undefined}
        />
      )}
      <div className="table-tools itinerary-tools">
        <div className="table-tools-left">
          {days.length ? <div className="day-navigation" aria-label="Chọn ngày lịch trình">
            <div className="day-stepper">
            <button className="button button-small day-arrow" type="button" aria-label="Ngày trước" disabled={effectiveIndex <= 0} onClick={() => setSelectedDay(days[effectiveIndex - 1].id)}>‹</button>
            <span className="day-current" aria-live="polite">{effectiveIndex < 0 ? 'Tất cả ngày' : <>{`Ngày ${effectiveIndex + 1}`}{days[effectiveIndex]?.date && <small>{formatDate(days[effectiveIndex].date)}</small>}{isHomNayDay(days[effectiveIndex]?.date, days, trip) && <span className="day-today-label">Hôm nay</span>}</>}</span>
            <button className="button button-small day-arrow" type="button" aria-label="Ngày tiếp theo" disabled={effectiveIndex < 0 || effectiveIndex >= days.length - 1} onClick={() => setSelectedDay(days[effectiveIndex + 1].id)}>›</button>
            </div>
            <button className="button button-small day-desktop-all" type="button" aria-pressed={effectiveIndex < 0} onClick={() => setSelectedDay(effectiveIndex < 0 ? days[0].id : 'all')}><Icon name="itinerary" />{effectiveIndex < 0 ? 'Chọn ngày đầu' : 'Tất cả ngày'}</button>
            <div className="mobile-day-navigation">
              <button className="button button-small mobile-day-all" type="button" aria-pressed={effectiveIndex < 0} onClick={() => setSelectedDay('all')}>Tất cả ngày</button>
              <div ref={dayStripRef} className={`mobile-day-strip${effectiveIndex >= 0 ? ' has-selected-day' : ''}`} role="group" aria-label="Chọn ngày lịch trình">
                {days.map((day, index) => {
                  const homNay = isHomNayDay(day.date, days, trip)
                  return <button className={`mobile-day-button${homNay ? ' has-today-label' : ''}`} key={day.id} type="button" aria-pressed={effectiveIndex === index} onClick={() => setSelectedDay(day.id)}>
                    <span>Ngày {index + 1}</span>{day.date && <small>{formatDate(day.date)}</small>}{homNay ? <span className="day-today-label">Hôm nay</span> : null}
                  </button>
                })}
              </div>
            </div>
          </div> : <span className="day-range">Chưa có ngày</span>}
          <div className="schedule-toggle" role="group" aria-label="Kiểu lịch trình">
            {[['parts', 'Theo buổi'], ['hourly', 'Theo giờ']].map(([mode, name]) => (
              <button
                key={mode}
                type="button"
                className={displayMode === mode ? 'active' : ''}
                aria-pressed={displayMode === mode}
                onClick={() => setLayout({ tripId: trip.id, mode })}
              >
                <Icon name={mode === 'parts' ? 'morning' : 'clock'} />{name}
              </button>
            ))}
          </div>
        </div>
        <ColumnControls {...columnProps} rows={activities} mobileExtra={{ label: 'Cài đặt ngày', disabled: busy || !days.length, onClick: openDaySettings }} />
      </div>

      <div ref={tableRef} className="table-scroll mobile-card-table" tabIndex={0} aria-label="Bảng lịch trình có thể cuộn ngang">
        <table className={`itinerary-table single-day${hourly ? ' hourly' : ''}`}>
          <colgroup>
            <col className="time-col" />
            <col className="activity-col" />
            <col className="location-col" />
            <col className="amount-col" />
            <col className="notes-col" />
            {columns.map(column => <col key={column.id} style={{ width: 190 }} />)}
            {editable && <col style={{ width: 120 }} />}
          </colgroup>
          <thead>
            <tr>
              <th scope="col"><ColumnLabel icon="clock">Giờ bắt đầu</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="itinerary">Hoạt động</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="pin">Địa điểm</ColumnLabel></th>
              <th scope="col"><ColumnLabel icon="expenses">Số tiền</ColumnLabel></th>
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
