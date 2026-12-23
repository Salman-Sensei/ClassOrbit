// Notifications of the signed-in user: one list, one Realtime subscription and one push switch,
// shared by the bell, the banner and anything else inside the app shell.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/index.js'
import { useToast } from '../components/ui.jsx'
import { disablePush, enablePush, isPushSupported, syncPush } from '../lib/push.js'
import { errorMessage } from '../lib/utils.js'
import { useAuth } from './AuthContext.jsx'
import { useDraft } from './DraftContext.jsx'

const PAGE_SIZE = 20
const NotificationsContext = createContext(null)

export function NotificationsProvider({ children }) {
  const { user, refreshProfile } = useAuth()
  const { reloadList, reloadLoaded } = useDraft()
  const toast = useToast()
  const navigate = useNavigate()
  const userId = user?.id

  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [push, setPush] = useState({ supported: isPushSupported(), enabled: false, busy: true })

  const reload = useCallback(async () => {
    try {
      const [rows, count] = await Promise.all([api.notifications.list({ limit: PAGE_SIZE }), api.notifications.unreadCount()])
      setItems(rows); setHasMore(rows.length === PAGE_SIZE); setUnread(count); setStatus('ready')
    } catch { setStatus((s) => (s === 'ready' ? s : 'error')) }
  }, [])

  const loadMore = async () => {
    try {
      const rows = await api.notifications.list({ limit: PAGE_SIZE, beforeId: items.at(-1)?.id })
      setItems((list) => [...list, ...rows.filter((r) => !list.some((x) => x.id === r.id))])
      setHasMore(rows.length === PAGE_SIZE)
    } catch (e) { toast.error(errorMessage(e)) }
  }

  // ---- live updates. The ref always holds the newest handler, so a render never restarts the subscription.
  const onNew = useRef(null)
  onNew.current = (n) => {
    reload()
    if (n.actor_id !== userId) toast.info(n.title)
    // the page behind the notification must show the new state too
    if (n.type.startsWith('timetable_')) {
      // someone's own change is already on their screen; reloading could disturb the editor
      if (n.actor_id !== userId) reloadList().catch(() => {})
    } else if (n.type === 'account') refreshProfile().then(reloadLoaded).catch(() => {}) // another section or teacher = other classes
  }
  useEffect(() => {
    if (!userId) return undefined
    reload()
    const unsubscribe = api.notifications.subscribe(userId, (n) => onNew.current(n))
    // Realtime does not replay what was missed while the laptop slept
    const onVisible = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { unsubscribe(); document.removeEventListener('visibilitychange', onVisible) }
  }, [userId, reload])

  // ---- changes: show them at once, reload if the server disagrees
  const change = async (optimistic, request) => {
    optimistic()
    try { await request() } catch (e) { toast.error(errorMessage(e)); reload() }
  }
  const markRead = (n) => !n.is_read && change(() => {
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x))); setUnread((c) => Math.max(0, c - 1))
  }, () => api.notifications.markRead(n.id))
  const markAllRead = () => change(() => {
    setItems((list) => list.map((x) => ({ ...x, is_read: true }))); setUnread(0)
  }, () => api.notifications.markAllRead(userId))
  const remove = (n) => change(() => {
    setItems((list) => list.filter((x) => x.id !== n.id)); if (!n.is_read) setUnread((c) => Math.max(0, c - 1))
  }, () => api.notifications.remove(n.id))
  const removeAll = () => change(() => { setItems([]); setUnread(0); setHasMore(false) }, () => api.notifications.removeAll(userId))

  // ---- push
  useEffect(() => {
    if (!userId) return undefined
    let alive = true
    syncPush(userId)
      .catch(() => false) // offline or not deployed yet: shown as "off", the switch still works
      .then((enabled) => alive && setPush({ supported: isPushSupported(), enabled, busy: false }))
    return () => { alive = false }
  }, [userId])

  const togglePush = async () => {
    const turnOn = !push.enabled
    setPush((p) => ({ ...p, busy: true }))
    try {
      await (turnOn ? enablePush(userId) : disablePush(userId))
      setPush((p) => ({ ...p, enabled: turnOn, busy: false }))
      toast.success(turnOn ? 'Push notifications are on for this browser' : 'Push notifications are off for this browser')
    } catch (e) {
      setPush((p) => ({ ...p, busy: false }))
      toast.error(errorMessage(e))
    }
  }

  // ---- a click on a push notification: mark it as read and go to its page
  const openPath = useRef(null)
  openPath.current = async (path) => {
    const url = new URL(path, window.location.origin)
    const id = Number(url.searchParams.get('notification'))
    url.searchParams.delete('notification')
    navigate(url.pathname + url.search, { replace: path === window.location.pathname + window.location.search })
    if (id) { await api.notifications.markRead(id).catch(() => {}); reload() }
  }
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('notification')) openPath.current(window.location.pathname + window.location.search)
    const onMessage = (e) => e.data?.type === 'open-notification' && openPath.current(e.data.path)
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [])

  const value = { items, unread, hasMore, status, reload, loadMore, markRead, markAllRead, remove, removeAll, push, togglePush }
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export const useNotifications = () => useContext(NotificationsContext)
