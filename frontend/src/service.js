import { createClient } from '@supabase/supabase-js'
import { newId, newTrip, roleFor } from './model.js'
import { sampleTrip } from './sample.js'
import { clearAuthReturn, rememberAuthReturn, restoreAuthReturn } from './authReturn.js'
import { createRecoveryWatcher } from './authRecovery.js'
import { validateSettlementTransition } from './settlement.js'

export const demo = !import.meta.env.VITE_API_BASE_URL
const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const authUrl = import.meta.env.VITE_SUPABASE_URL
const authKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
// Capture before Supabase processes and potentially clears callback parameters.
const authCallbackMarker = typeof window === 'undefined' ? null : new URL(window.location.href).searchParams.get('tripplan_auth_return')
const auth = !demo && authUrl && authKey ? createClient(authUrl, authKey) : null
const recoveryWatcher = createRecoveryWatcher(auth)
const sessionKey = 'tripplan:demo-user'
const unavailable = 'Không tìm thấy chuyến đi hoặc bạn chưa được cấp quyền truy cập.'
const forbidden = 'Bạn không có quyền thực hiện thao tác này.'
const revisionConflict = () => Object.assign(new Error('Chuyến đi vừa được cập nhật.'), { code: 'revision_conflict' })
let database

function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('tripplan-preview', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('trips', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('Không thể mở dữ liệu trên trình duyệt.'))
  }).catch(error => {
    database = undefined
    throw error
  })
  return database
}

async function transaction(mode, work) {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('trips', mode)
    let outcome
    let failure
    tx.oncomplete = () => resolve(outcome)
    tx.onabort = () => reject(failure || new Error('Không thể lưu dữ liệu trên trình duyệt.'))
    const get = (id, done) => {
      const request = tx.objectStore('trips').get(id)
      request.onsuccess = () => {
        try {
          outcome = done(request.result)
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
    }
    const put = trip => tx.objectStore('trips').put(trip)
    const remove = id => tx.objectStore('trips').delete(id)
    try {
      const result = work({ get, put, remove })
      if (result !== undefined) outcome = result
    } catch (error) {
      failure = error
      tx.abort()
    }
  })
}

function access(trip, user, key) {
  const role = trip && roleFor(trip, user?.id, key)
  if (!role) throw new Error(unavailable)
  return role
}

function response(trip, role) {
  if (role !== 'viewer') return { trip, role }
  const { members, ownerId, shareKey, votes, ...view } = trip
  return { trip: { ...view, votes: Object.fromEntries(Object.values(votes).map((hotel, i) => [i, hotel])) }, role }
}

async function request(path, { method = 'GET', data, key, revision } = {}) {
  try {
    const { data: sessionData } = auth ? await auth.auth.getSession() : { data: null }
    const headers = { Accept: 'application/json' }
    if (data) headers['Content-Type'] = 'application/json'
    if (sessionData?.session) headers.Authorization = `Bearer ${sessionData.session.access_token}`
    if (key) headers['X-Trip-View-Key'] = key
    if (revision !== undefined) headers['If-Match'] = `"${revision}"`
    const result = await fetch(`${apiBase}${path}`, {
      method, headers, cache: 'no-store', body: data ? JSON.stringify(data) : undefined,
    })
    if ([403, 404].includes(result.status)) throw new Error(method === 'GET' ? unavailable : forbidden)
    if (result.status === 401) throw new Error('Vui lòng đăng nhập lại để tiếp tục.')
    if ([409, 412].includes(result.status)) throw revisionConflict()
    if (!result.ok) throw new Error('Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.')
    return result.status === 204 ? null : await result.json()
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error('Không thể kết nối với dịch vụ chuyến đi. Vui lòng thử lại.')
    }
    throw error
  }
}

const tripPath = id => `/trips/${encodeURIComponent(id)}`
const demoUser = email => email ? { id: email, email } : null
const authReturnStorage = () => { try { return window.localStorage } catch { return null } }

export function observeUser(onUser, onError, onRecovery = () => {}) {
  if (demo) {
    try {
      onUser(demoUser(sessionStorage.getItem(sessionKey)))
    } catch {
      onError('Trình duyệt không cho phép lưu phiên đăng nhập.')
    }
    return () => {}
  }
  if (!auth) {
    onUser(null)
    return () => {}
  }
  const callback = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  if (callback.has('error')) onError('Liên kết xác nhận không hợp lệ hoặc đã hết hạn. Hãy yêu cầu gửi lại email xác nhận.')
  const stopRecovery = recoveryWatcher.listen(onRecovery)
  const { data: { subscription } } = auth.auth.onAuthStateChange((event, session) => {
    if (session?.user && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) restoreAuthReturn(authReturnStorage(), window.location, authCallbackMarker)
    onUser(session?.user || null)
  })
  return () => { stopRecovery(); subscription.unsubscribe() }
}

function verificationRedirect() {
  let marker = null
  try { marker = rememberAuthReturn(authReturnStorage(), window.location, crypto.randomUUID()) } catch { /* Optional route restoration. */ }
  const redirect = new URL(window.location.pathname, window.location.origin)
  if (marker) redirect.searchParams.set('tripplan_auth_return', marker)
  return redirect.href
}

export async function signIn(email, password) {
  const address = email.trim().toLowerCase()
  if (demo) {
    sessionStorage.setItem(sessionKey, address)
    return demoUser(address)
  }
  if (!auth) throw new Error('Chưa cấu hình dịch vụ đăng nhập.')
  const { data, error } = await auth.auth.signInWithPassword({ email: address, password })
  if (error) throw new Error(error.code === 'email_not_confirmed' ? 'Vui lòng xác nhận email trước khi đăng nhập.' : 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.')
  if (!data.user?.email_confirmed_at) {
    await auth.auth.signOut()
    throw new Error('Vui lòng xác nhận email trước khi đăng nhập.')
  }
  return data.user
}

export async function signUp(email, password) {
  if (!auth) throw new Error('Chưa cấu hình dịch vụ đăng ký.')
  const { data, error } = await auth.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: verificationRedirect() } })
  if (error) throw new Error(error.code === 'weak_password' ? 'Mật khẩu quá yếu. Hãy chọn mật khẩu mạnh hơn.' : 'Không thể đăng ký. Kiểm tra thông tin và thử lại.')
  if (data.session) {
    await auth.auth.signOut()
    throw new Error('Dịch vụ chưa bật xác nhận email. Vui lòng liên hệ quản trị viên.')
  }
}

export async function resendVerification(email) {
  if (!auth) throw new Error('Chưa cấu hình dịch vụ đăng ký.')
  const { error } = await auth.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: verificationRedirect() } })
  if (error) throw new Error('Không thể gửi lại email xác nhận. Vui lòng thử lại sau.')
}

export async function requestPasswordReset(email) {
  if (!auth) throw new Error('Chưa cấu hình dịch vụ đăng nhập.')
  const { error } = await auth.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: verificationRedirect() })
  if (error) throw new Error('Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại sau.')
}

export async function updatePassword(password) {
  if (!auth) throw new Error('Chưa cấu hình dịch vụ đăng nhập.')
  const { error } = await auth.auth.updateUser({ password })
  if (error) throw new Error('Không thể đổi mật khẩu. Liên kết có thể đã hết hạn hoặc mật khẩu quá yếu.')
}

export async function signOut() {
  if (demo) {
    sessionStorage.removeItem(sessionKey)
    return
  }
  if (auth) {
    clearAuthReturn(authReturnStorage())
    const { error } = await auth.auth.signOut()
    if (error) throw new Error('Đăng xuất chưa thành công. Vui lòng thử lại.')
  }
}

export async function openSample() {
  return transaction('readwrite', ({ get, put }) => get('sample-trip', existing => {
    const trip = existing || sampleTrip()
    if (!existing) put(trip)
    return { id: trip.id, key: trip.shareKey }
  }))
}

export function getTrip(id, key, user) {
  if (!demo) return request(tripPath(id), { key })
  return transaction('readonly', ({ get }) => get(id, trip => response(trip, access(trip, user, key))))
}

export async function listTrips(user) {
  if (!user) throw new Error('Vui lòng đăng nhập để xem chuyến đi.')
  if (!demo) return request('/trips')
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('trips', 'readonly')
    const request = tx.objectStore('trips').getAll()
    request.onsuccess = () => resolve({ trips: request.result.map(trip => ({ trip, role: roleFor(trip, user.id, '') })).filter(item => item.role === 'owner' || item.role === 'editor').map(({ trip, role }) => ({ id: trip.id, title: trip.title, date: trip.days?.[0]?.date || '', role })) })
    request.onerror = () => reject(new Error('Không thể tải chuyến đi.'))
  })
}

export async function verifyShareLink(id, key) {
  if (!key) throw new Error('Liên kết không còn hợp lệ.')
  if (!demo) return request(`${tripPath(id)}/share/validate`, { key })
  return transaction('readonly', ({ get }) => get(id, trip => {
    if (!trip || trip.shareKey !== key) throw new Error('Liên kết không còn hợp lệ.')
  }))
}

export function createTrip(input, user) {
  if (!user) throw new Error('Đăng nhập để tạo chuyến đi.')
  if (!demo) return request('/trips', { method: 'POST', data: input })
  const trip = newTrip({ ...input, userId: user.id })
  return transaction('readwrite', ({ put }) => {
    put(trip)
    return response(trip, 'owner')
  })
}

export function saveTrip(candidate, key, user) {
  const { ownerId, members, shareKey, revision, ...content } = candidate
  if (!demo) return request(tripPath(candidate.id), { method: 'PUT', data: content, key, revision })
  return transaction('readwrite', ({ get, put }) => get(candidate.id, current => {
    const role = access(current, user, key)
    if (role === 'viewer') throw new Error(forbidden)
    if (current.revision !== revision || current.shareKey !== shareKey) throw revisionConflict()
    validateSettlementTransition(current, content)
    const validHotels = new Set(content.hotels.map(hotel => hotel.id))
    const votes = Object.fromEntries(Object.entries(current.votes).filter(([, hotelId]) => validHotels.has(hotelId)))
    const choice = content.votes[user.id]
    if (validHotels.has(choice)) votes[user.id] = choice
    else delete votes[user.id]
    const trip = { ...current, ...content, votes, revision: revision + 1 }
    put(trip)
    return response(trip, role)
  }))
}

export function deleteTrip(trip, user) {
  if (!demo) return request(tripPath(trip.id), { method: 'DELETE', revision: trip.revision })
  return transaction('readwrite', ({ get, remove }) => get(trip.id, current => {
    if (access(current, user, '') !== 'owner') throw new Error(forbidden)
    if (current.revision !== trip.revision || current.shareKey !== trip.shareKey) throw revisionConflict()
    remove(trip.id)
  }))
}

function ownerChange(trip, user, change) {
  return transaction('readwrite', ({ get, put }) => get(trip.id, current => {
    if (access(current, user, '') !== 'owner') throw new Error(forbidden)
    if (current.revision !== trip.revision || current.shareKey !== trip.shareKey) throw revisionConflict()
    const next = { ...current, ...change(current), revision: current.revision + 1 }
    put(next)
    return response(next, 'owner')
  }))
}

export function rotateShare(trip, user) {
  if (!demo) return request(`${tripPath(trip.id)}/share/rotate`, { method: 'POST', revision: trip.revision })
  return ownerChange(trip, user, () => ({ shareKey: newId() }))
}

export function updateMembership(trip, user, email, remove = false) {
  const data = { email: email.trim().toLowerCase(), remove }
  if (!demo) return request(`${tripPath(trip.id)}/members`, { method: 'POST', data, revision: trip.revision })
  return ownerChange(trip, user, current => {
    if (data.email === current.ownerId) throw new Error('Chủ chuyến đi đã có quyền quản lý.')
    const members = current.members.filter(member => member !== data.email)
    if (!remove) members.push(data.email)
    const votes = { ...current.votes }
    if (remove) delete votes[data.email]
    return { members, votes }
  })
}

export async function uploadImage(file, trip) {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 4_500_000) {
    throw new Error('Chọn ảnh JPG, PNG, WebP hoặc GIF tối đa 4,5 MB.')
  }
  try {
    const decoded = await createImageBitmap(file)
    decoded.close()
  } catch {
    throw new Error('Không thể đọc ảnh đã chọn.')
  }
  if (demo) {
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(new Error('Không thể đọc ảnh đã chọn.'))
      reader.readAsDataURL(file)
    })
    return { id: newId(), name: file.name, url }
  }
  const path = `${tripPath(trip.id)}/uploads`
  const { id, headers } = await request(path, {
    method: 'POST', data: { name: file.name, type: file.type, size: file.size },
  })
  try {
    // Use the configured API origin (and its dev proxy), never a URL supplied
    // by the response as a destination for the upload capability.
    const result = await fetch(`${apiBase}${path}/${encodeURIComponent(id)}/data`, { method: 'PUT', headers, body: file })
    if (!result.ok) throw new Error()
  } catch {
    throw new Error('Tải ảnh lên chưa thành công. Vui lòng thử lại.')
  }
  return request(`${path}/${encodeURIComponent(id)}/complete`, { method: 'POST' })
}

// The integrated backend returns only same-trip asset paths. Resolve them with
// current access credentials instead of exposing a durable public image URL.
export async function fetchTripImage(path, signal) {
  if (!/^\/trips\/[a-f\d-]{36}\/assets\/[a-f\d-]{36}$/i.test(path)) throw new Error('Đường dẫn ảnh không hợp lệ.')
  const { data: sessionData } = auth ? await auth.auth.getSession() : { data: null }
  const headers = {}
  if (sessionData?.session?.access_token) headers.Authorization = `Bearer ${sessionData.session.access_token}`
  const key = new URLSearchParams(window.location.hash.split('?')[1] || '').get('k')
  if (key) headers['X-Trip-View-Key'] = key
  const result = await fetch(`${apiBase}${path}`, { headers, cache: 'no-store', signal })
  if (!result.ok) throw new Error('Không thể tải ảnh.')
  return result.blob()
}
