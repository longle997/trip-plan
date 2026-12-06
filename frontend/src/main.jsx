import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Itinerary from './Itinerary.jsx'
import Sections from './Sections.jsx'
import { AddSection, CreateForm, ManageSections, SharePanel, SignInForm, sectionList } from './TripDialogs.jsx'
import { Dialog, EditorForm, Field } from './ui.jsx'
import { formatDate, mergePolledTrip, parseTripRoute, rebaseTrip, tripRoute } from './model.js'
import * as service from './service.js'
import { loadTripList } from './tripListLoader.js'
import TripCover from './TripCover.jsx'
import ExcelImport from './ExcelImport.jsx'
import Icon from './Icons.jsx'
import './styles.css'

function Brand({ onClick }) {
  return <button type="button" className="brand-home" onClick={onClick}>
    <span className="brand-mark"><Icon name="brand" /></span>TripPlan
  </button>
}

function Home({ user, openCreate, openTrip, openSample, signIn, signOut, error, home, busy, navigate }) {
  const [link, setLink] = useState('')
  const [list, setList] = useState({ userId: null, status: 'loading', trips: [] })
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!user) return undefined
    return loadTripList(user, service.listTrips, setList)
  }, [user?.id, retry])
  return <section className="home-screen react-home" aria-label="Trang chủ TripPlan">
    <div className="home-inner">
      <nav className="home-nav">
        <Brand onClick={home} />
        <button type="button" className="button button-small" onClick={user ? signOut : signIn}>
          {user ? 'Đăng xuất' : 'Đăng nhập'}
        </button>
      </nav>
      <div className="home-hero">
        <div className="home-copy">
          <div className="eyebrow">Dành thời gian cho những điều thú vị</div>
          <h1 className="home-title">Chuyến đi vui bắt đầu từ kế hoạch chung.</h1>
          <p>Lưu lịch trình, thông tin và ý tưởng ở một nơi. Gửi liên kết để cả nhóm cùng lên kế hoạch.</p>
          <button className="button button-primary" type="button" onClick={openCreate}>Tạo chuyến đi <span aria-hidden="true">→</span></button>
          {service.demo && <button className="button home-sample" type="button" onClick={openSample} disabled={busy}>Mở chuyến đi mẫu</button>}
          <div className="home-proof"><span>↗ Chia sẻ qua liên kết chỉ xem</span></div>
          {service.demo && <p className="field-help">Bản thử lưu dữ liệu trên trình duyệt này.</p>}
        </div>
        <form className="home-card" onSubmit={event => { event.preventDefault(); openTrip(link) }}>
          <h2>Đã có kế hoạch?</h2>
          <p>Dán liên kết chuyến đi mà nhóm đã chia sẻ.</p>
          <Field label="Liên kết chuyến đi"><input name="trip-link" required value={link} onChange={event => setLink(event.target.value)} placeholder="https://…" /></Field>
          <button type="submit" className="button button-primary home-wide">Mở chuyến đi <span aria-hidden="true">→</span></button>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="home-or">hoặc bắt đầu mới</div>
          <button type="button" className="button home-wide" onClick={openCreate}>Tạo chuyến đi mới</button>
        </form>
        <div className="home-art" aria-hidden="true">
          <div className="paper-note">
            <div className="eyebrow">Vài ngày ở Kyoto</div>
            <div className="note-day"><span>NGÀY 1 · SÁNG</span><strong>Đến nơi và nhận phòng</strong></div>
            <div className="paper-line" />
            <div className="note-day"><span>NGÀY 1 · CHIỀU</span><strong>Dạo quanh phố cổ</strong></div>
            <div className="paper-line" />
            <div className="note-day"><span>NGÀY 1 · TỐI</span><strong>Tìm một quán ăn nhỏ</strong></div>
          </div>
        </div>
      </div>
      {user && <section className="home-card" aria-label="Chuyến đi của bạn">
        <h2>Chuyến đi của bạn</h2>
        {(list.userId !== user.id || list.status === 'loading') && <p>Đang tải chuyến đi…</p>}
        {list.userId === user.id && list.status === 'error' && <p role="alert">Không thể tải chuyến đi. <button type="button" className="button button-small" onClick={() => setRetry(value => value + 1)}>Thử lại</button></p>}
        {list.userId === user.id && list.status === 'ready' && (list.trips.length ? <ul>{list.trips.map(trip => <li key={trip.id}><button type="button" className="button button-quiet" onClick={() => navigate({ id: trip.id })}>{trip.title} {trip.date && `· ${formatDate(trip.date)}`} · {trip.role === 'owner' ? 'Chủ chuyến đi' : 'Thành viên'}</button></li>)}</ul> : <p>Bạn chưa có chuyến đi nào.</p>)}
      </section>}
    </div>
  </section>
}

function SectionNav({ sidebar, trip, selected, select, add, manage }) {
  return <nav className={sidebar ? 'nav-list' : 'sections'} aria-label={sidebar ? 'Điều hướng các mục' : 'Các mục trong chuyến đi'}>
    {sectionList(trip).map(([id, icon, name]) => <button key={id} type="button"
      className={`${sidebar ? 'nav-item' : 'section-button'} section-nav${selected === id ? ' active' : ''}`}
      data-section={id} aria-current={selected === id ? 'page' : undefined} onClick={() => select(id)}>
      <Icon name={id} className={sidebar ? 'nav-icon' : ''} />{name}
    </button>)}
    {!sidebar && add && <>
      <button className="section-button add-section" type="button" onClick={add}>＋ Thêm mục</button>
      <button className="section-button" type="button" onClick={manage}>Sắp xếp mục</button>
    </>}
  </nav>
}

function Workspace({ record, user, section, setSection, modal, update, busy, error, recent, navigate, home, openCreate, share, removeTrip, authAction }) {
  const { trip, role } = record
  const editable = role === 'owner' || role === 'editor'
  const visibleSection = sectionList(trip).some(([id]) => id === section) ? section : 'itinerary'
  const days = trip.days || []
  const dates = days.map(day => day.date).filter(Boolean)
  const status = busy ? 'Đang lưu…' : service.demo ? 'Dữ liệu trên trình duyệt này' : editable ? 'Đã tải dữ liệu chuyến đi' : 'Chế độ chỉ xem'
  const select = setSection
  const add = () => modal.open('Thêm mục', <AddSection trip={trip} save={update} close={modal.close} selectSection={select} />)
  const manage = () => modal.open('Sắp xếp mục', <ManageSections trip={trip} save={update} close={modal.close} selectSection={select} />)
  const editTitle = () => modal.open('Sửa tên chuyến đi', <EditorForm close={modal.close} onSave={data => {
    const title = data.get('title').trim()
    if (!title) throw new Error('Nhập tên chuyến đi.')
    return update({ ...trip, title }, 'Đã cập nhật tên chuyến đi.')
  }}>
    <Field label="Tên chuyến đi"><input name="title" required maxLength="100" defaultValue={trip.title} /></Field>
  </EditorForm>)
  return <div className="app">
    <aside className="sidebar" aria-label="Điều hướng chuyến đi">
      <Brand onClick={home} />
      <div className="nav-label">Chuyến đi của bạn</div>
      <nav className="nav-list" aria-label="Chuyến đi gần đây">
        <button className="nav-item active" type="button" onClick={() => select('itinerary')}><Icon name="pin" />{trip.title}</button>
        {recent.filter(item => item.id !== trip.id).map(item => <button key={item.id} type="button" className="nav-item"
          onClick={() => navigate(item)}><Icon name="pin" />{item.title}</button>)}
      </nav>
      <div className="sidebar-rule" />
      <div className="nav-label">Chuyến đi này</div>
      <SectionNav sidebar trip={trip} selected={visibleSection} select={select} />
      <div className="sidebar-rule" />
      <button className="new-trip" type="button" onClick={openCreate}>＋ Tạo chuyến đi</button>
      <div className="sidebar-bottom"><div className="saved-label"><span className="saved-dot" />{status}</div>
        {service.demo && <div className="sidebar-note">Bản thử trên trình duyệt</div>}
      </div>
    </aside>
    <main className="main">
      <div className="trip-hero">
      <header className="topbar">
        <div className="breadcrumb">Chuyến đi của bạn / <strong>{trip.title}</strong></div>
        <div className="top-actions">
          <button type="button" className="button button-small open-other" onClick={home}>↗ Mở chuyến đi khác</button>
          <button type="button" className="button button-small" onClick={authAction}>{user ? 'Đăng xuất' : 'Đăng nhập'}</button>
          <button type="button" className="button button-primary button-small" onClick={share}>↗ Chia sẻ chuyến đi</button>
        </div>
      </header>
      <section className="trip-header" aria-labelledby="trip-title">
        <div>
          <h1 id="trip-title">{trip.title}
            {editable && <button type="button" className="edit-title" aria-label="Sửa tên chuyến đi" onClick={editTitle}><Icon name="edit" /></button>}
          </h1>
          <div className="trip-meta">
            <span>{days.length} ngày</span>
            {!!dates.length && <><span className="meta-dot" /><span>{formatDate(dates[0])}{dates.at(-1) !== dates[0] ? ` – ${formatDate(dates.at(-1))}` : ''}</span></>}
            <span className="meta-dot" /><span id="trip-schedule">{trip.mode === 'hourly' ? 'Lịch theo giờ' : 'Lịch theo buổi'}</span>
            {!editable && <><span className="meta-dot" /><strong>Chỉ xem</strong></>}
          </div>
        </div>
        <div className="header-right">
          {!!trip.people.length && <div className="collab">
            <div className="collab-label">Cùng đi</div>
            <div className="avatars" aria-label={`${trip.people.length} thành viên trong danh sách`}>
              {trip.people.slice(0, 4).map(person => <span key={person.id} className="avatar" title={person.name}>{Array.from(person.name)[0]}</span>)}
            </div>
          </div>}
          {editable && <button type="button" className="button button-small" disabled={busy} onClick={() => modal.open('Nhập dữ liệu từ Excel', <ExcelImport trip={trip} save={update} close={modal.close} />)}>Nhập Excel</button>}
          {role === 'owner' && <button type="button" className="button button-small" onClick={share}>Quản lý liên kết</button>}
          {role === 'owner' && <button type="button" className="button button-small" disabled={busy} onClick={removeTrip}>Xóa chuyến đi</button>}
        </div>
      </section>
      <SectionNav trip={trip} selected={visibleSection} select={select} add={editable ? add : null} manage={manage} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className={`workspace-layout${visibleSection === 'itinerary' ? ' has-trip-summary' : ''}`}>
        <section id="section-content" className="work-area" aria-label="Nội dung chuyến đi">
          {visibleSection === 'itinerary'
            ? <Itinerary trip={trip} sectionId={visibleSection} editable={editable} busy={busy} save={update} modal={modal} />
            : <Sections trip={trip} sectionId={visibleSection} editable={editable} user={user} busy={busy} save={update} modal={modal} />}
        </section>
        {visibleSection === 'itinerary' && <aside className="trip-summary" aria-labelledby="trip-summary-title">
          <TripCover trip={trip} editable={editable} busy={busy} modal={modal} update={update} />
          <h2 id="trip-summary-title">Thông tin chuyến đi</h2>
          <dl>
            <div><dt>Chuyến đi</dt><dd>{trip.title}</dd></div>
            <div><dt>Ngày đi</dt><dd>{dates.length ? formatDate(dates[0]) : 'Chưa đặt'}</dd></div>
            <div><dt>Số ngày</dt><dd>{days.length} ngày</dd></div>
            <div><dt>Thành viên</dt><dd>{trip.people.length} người</dd></div>
          </dl>
        </aside>}
      </div>
    </main>
  </div>
}

const recentKey = userId => `tripplan:recent:${userId}`
function readRecent(userId) {
  try { return JSON.parse(localStorage.getItem(recentKey(userId))) || [] } catch { return [] }
}

function App() {
  const [route, setRoute] = useState(() => parseTripRoute(window.location.href))
  const [user, setUser] = useState(undefined)
  const [record, setRecord] = useState(null)
  const [section, setSection] = useState('itinerary')
  const [recent, setRecent] = useState({ userId: null, trips: [] })
  const [dialog, setDialog] = useState(null)
  const [toastText, setToastText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const accessRef = useRef(null)
  const latestRecord = useRef(null)
  const pending = useRef(false)
  const opener = useRef(null)
  const dialogCount = useRef(0)
  const toastTimer = useRef(null)

  useEffect(() => service.observeUser(setUser, message => { setError(message); setUser(null) }, () => {
    open('Đặt mật khẩu', <EditorForm close={close} submitLabel="Lưu mật khẩu" onSave={async data => {
      if (data.get('password') !== data.get('confirm')) throw new Error('Mật khẩu xác nhận không khớp.')
      await service.updatePassword(data.get('password'))
      toast('Đã cập nhật mật khẩu.')
    }}>
      <Field label="Mật khẩu mới"><input name="password" type="password" autoComplete="new-password" minLength={6} required /></Field>
      <Field label="Xác nhận mật khẩu"><input name="confirm" type="password" autoComplete="new-password" minLength={6} required /></Field>
    </EditorForm>)
  }), [])
  useEffect(() => {
    const change = () => {
      setRoute(parseTripRoute(window.location.href))
      setSection('itinerary')
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  function navigate({ id, key }) {
    setError('')
    const hash = tripRoute(id, key)
    if (window.location.hash === hash) setRefresh(value => value + 1)
    else window.location.hash = hash
  }
  function home() {
    setError('')
    window.location.hash = ''
  }
  useEffect(() => {
    if (!route || user === undefined) return
    let active = true
    setError('')
    async function load(initial) {
      if (!initial && (pending.current || document.hidden)) return
      try {
        const next = await service.getTrip(route.id, route.key, user)
        if (!active || (!initial && pending.current)) return
        setError('')
        setRecord(previous => mergePolledTrip(previous, next, identity))
      } catch (failure) {
        if (!active || (!initial && pending.current)) return
        setError(failure.message)
        if (initial || /chưa được cấp quyền|đăng nhập lại/i.test(failure.message)) {
          setRecord(null)
          setDialog(null)
        }
      }
    }
    const identity = JSON.stringify([route.id, route.key, user?.id, refresh])
    load(true)
    const interval = window.setInterval(() => load(false), 5000)
    return () => { active = false; clearInterval(interval) }
  }, [route, user, refresh])

  const identity = route && JSON.stringify([route.id, route.key, user?.id, refresh])
  const current = record?.identity === identity ? record : null
  latestRecord.current = current
  useEffect(() => {
    if (!current || !user || current.role === 'viewer') return
    const previous = readRecent(user.id)
    const trips = [{ id: current.trip.id, title: current.trip.title }, ...previous.filter(item => item.id !== current.trip.id)].slice(0, 8)
    try { localStorage.setItem(recentKey(user.id), JSON.stringify(trips)) } catch { /* Recent trips are convenience data. */ }
    setRecent({ userId: user.id, trips })
  }, [current?.trip.id, current?.trip.title, current?.role, user?.id])

  function toast(message) {
    clearTimeout(toastTimer.current)
    setToastText(message)
    toastTimer.current = window.setTimeout(() => setToastText(''), 3800)
  }

  function open(title, contents, description) {
    if (!document.activeElement?.closest('dialog')) opener.current = document.activeElement
    setDialog({ id: ++dialogCount.current, title, contents, description })
  }
  function close() {
    setDialog(null)
    const previous = opener.current
    requestAnimationFrame(() => {
      if (document.querySelector('dialog[open]')) return
      const target = previous?.isConnected && !previous.disabled ? previous
        : document.querySelector('.sections [aria-current=page], .home-nav .button, .brand-home')
      target?.focus({ preventScroll: true })
    })
  }
  const modal = { open, close, toast, upload: file => {
    if (!current || current.role === 'viewer') throw new Error('Bạn không có quyền tải ảnh lên.')
    return service.uploadImage(file, current.trip)
  } }

  async function act(operation) {
    if (pending.current) throw new Error('Đang lưu yêu cầu trước. Vui lòng thử lại.')
    pending.current = true
    const context = accessRef.current
    setBusy(true)
    try {
      const next = await operation()
      if (context !== accessRef.current) throw new Error('Phiên chuyến đi đã thay đổi.')
      return next
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  accessRef.current = identity
  async function update(nextTrip, message, options = {}) {
    const latest = latestRecord.current
    if (!current || latest?.identity !== identity || latest.role === 'viewer') throw new Error('Bạn không có quyền chỉnh sửa chuyến đi.')
    if (options.strictRevision && latest.trip.revision !== nextTrip.revision) throw new Error(options.conflictMessage || 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại trước khi nhập.')
    const candidate = latest.trip.revision === current.trip.revision ? nextTrip : rebaseTrip(current.trip, nextTrip, latest.trip)
    try {
      const next = await act(() => service.saveTrip(candidate, route.key, user))
      setRecord({ ...next, identity })
      if (message) toast(message)
      return next
    } catch (failure) {
      if (failure.code !== 'revision_conflict') throw failure
      const refreshed = await service.getTrip(route.id, route.key, user)
      if (accessRef.current !== identity) throw new Error('Phiên chuyến đi đã thay đổi.')
      setRecord({ ...refreshed, identity })
      throw new Error('Đã tải thay đổi mới. Kiểm tra nội dung rồi lưu lại để áp dụng chỉnh sửa.')
    }
  }
  function openCreate(account = user) {
    if (!account) return openSignIn(true)
    open('Tạo chuyến đi', <CreateForm close={close} onCreate={async input => {
      const { trip } = await act(() => service.createTrip(input, account))
      navigate({ id: trip.id })
      toast('Đã tạo chuyến đi.')
    }} />)
  }
  function openSignIn(createAfter = false) {
    open('Đăng nhập', <SignInForm close={close} onSignIn={async (email, password) => {
      const account = await service.signIn(email, password)
      if (account) {
        setUser(account)
        if (createAfter) openCreate(account)
        else close()
      }
      return account
    }} />, createAfter ? 'Đăng nhập để tạo chuyến đi.' : undefined)
  }
  async function signOut() {
    try {
      await service.signOut()
      close()
      setUser(null)
      if (route && !route.key) home()
    } catch (failure) { toast(failure.message) }
  }
  function removeTrip() {
    const shown = current.trip
    open('Xóa chuyến đi', <EditorForm close={close} submitLabel="Xóa chuyến đi" onSave={async () => {
      const latest = latestRecord.current
      if (!latest || latest.identity !== identity || latest.role !== 'owner') throw new Error('Bạn không có quyền quản lý chuyến đi.')
      try {
        await act(() => service.deleteTrip(shown, user))
      } catch (failure) {
        if (failure.code !== 'revision_conflict') throw failure
        throw new Error('Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại trước khi xóa.')
      }
      const trips = readRecent(user.id).filter(item => item.id !== shown.id)
      try { localStorage.setItem(recentKey(user.id), JSON.stringify(trips)) } catch { /* Recent trips are convenience data. */ }
      setRecent({ userId: user.id, trips })
      setRecord(null)
      home()
      toast('Đã xóa chuyến đi.')
    }}>
      <p>Bạn có chắc muốn xóa “{shown.title}”? Toàn bộ nội dung sẽ bị xóa vĩnh viễn và mọi người sẽ không thể truy cập.</p>
    </EditorForm>)
  }
  function share() {
    const makeLink = (id, key) => key ? `${window.location.origin}${window.location.pathname}${tripRoute(id, key)}` : ''
    async function ownerOperation(operation, expectedShareKey) {
      const latest = latestRecord.current
      if (!latest || latest.identity !== identity || latest.role !== 'owner') {
        throw new Error('Bạn không có quyền quản lý chuyến đi.')
      }
      async function checkShareKey(trip) {
        if (!expectedShareKey) return
        if (trip.shareKey && trip.shareKey !== expectedShareKey) {
          throw new Error('Liên kết đã thay đổi. Đóng và mở lại hộp thoại để kiểm tra liên kết mới.')
        }
        await service.verifyShareLink(route.id, expectedShareKey, user)
        if (accessRef.current !== identity) throw new Error('Phiên chuyến đi đã thay đổi.')
      }
      await checkShareKey(latest.trip)
      let next
      try {
        next = await act(() => operation(latest.trip))
      } catch (failure) {
        if (failure.code !== 'revision_conflict') throw failure
        const refreshed = await service.getTrip(route.id, route.key, user)
        if (accessRef.current !== identity || refreshed.role !== 'owner') {
          throw new Error('Bạn không có quyền quản lý chuyến đi.')
        }
        setRecord({ ...refreshed, identity })
        if (refreshed.trip.shareKey && latest.trip.shareKey && refreshed.trip.shareKey !== latest.trip.shareKey) {
          throw new Error('Chuyến đi hoặc liên kết đã thay đổi. Đóng và mở lại hộp thoại để kiểm tra.')
        }
        await checkShareKey(refreshed.trip)
        next = await act(() => operation(refreshed.trip))
      }
      setRecord({ ...next, identity })
      return next
    }
    open('Liên kết chỉ xem', <SharePanel initial={current} keyFromLink={route.key}
      onRotate={shown => ownerOperation(trip => service.rotateShare(trip, user), shown.shareKey)}
      onMember={(_trip, email, remove) => ownerOperation(trip => service.updateMembership(trip, user, email, remove))}
      verifyLink={async shown => {
        const latest = latestRecord.current
        if (!latest || latest.identity !== identity
            || (latest.trip.shareKey && latest.trip.shareKey !== shown) || accessRef.current !== identity) {
          throw new Error('Liên kết đã thay đổi. Đóng và mở lại hộp thoại để kiểm tra liên kết mới.')
        }
        await service.verifyShareLink(route.id, shown, user)
        if (accessRef.current !== identity) throw new Error('Phiên chuyến đi đã thay đổi.')
      }}
      makeLink={makeLink} />)
  }
  async function openSample() {
    try { navigate(await act(service.openSample)) } catch (failure) { setError(failure.message) }
  }
  function openLink(link) {
    const parsed = parseTripRoute(link)
    if (!parsed) { setError('Liên kết chuyến đi không hợp lệ.'); return }
    navigate(parsed)
  }

  return <>
    {!route
      ? <Home key={user?.id || 'signed-out'} user={user} busy={busy} error={error} home={home} navigate={navigate} openCreate={() => openCreate()} openTrip={openLink}
        openSample={openSample} signIn={() => openSignIn()} signOut={signOut} />
      : current
        ? <Workspace record={current} user={user} section={section} setSection={setSection} modal={modal} update={update}
          recent={current.role !== 'viewer' && user && recent.userId === user.id ? recent.trips : []}
          navigate={navigate} busy={busy} error={error} home={home} openCreate={() => openCreate()} share={share} removeTrip={removeTrip}
          authAction={user ? signOut : () => openSignIn()} />
        : <main className="boot-state">
          <Brand onClick={home} />
          <h1>{error ? 'Không thể mở chuyến đi' : 'Đang mở chuyến đi…'}</h1>
          {error && <><p role="alert">{error}</p>
            <button className="button" type="button" onClick={home}>Về trang chủ</button>
            <button className="button" type="button" onClick={() => setRefresh(value => value + 1)}>Thử lại</button>
            {!user && <button className="button button-primary" type="button" onClick={() => openSignIn()}>Đăng nhập</button>}
          </>}
        </main>}
    {dialog && <Dialog key={dialog.id} title={dialog.title} description={dialog.description} onClose={close}>{dialog.contents}</Dialog>}
    <div className={`toast${toastText ? ' show' : ''}`} role="status">{toastText}</div>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
