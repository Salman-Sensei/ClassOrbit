import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/index.js'
import { useAuth } from '../context/AuthContext.jsx'

/** Notifications for the signed-in user, kept live (Supabase Realtime, or the demo event bus). */
export function useNotifications(onNew) {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const onNewRef = useRef(onNew)
  onNewRef.current = onNew // a fresh callback each render must not restart the subscription

  const reload = useCallback(async () => {
    try { setItems(await api.notifications.list()) } catch { /* not critical */ }
  }, [])

  useEffect(() => {
    if (!user) return undefined
    reload()
    return api.notifications.subscribe(() => { reload(); onNewRef.current?.() })
  }, [user, reload])

  const markRead = useCallback(async (id) => { await api.notifications.markRead(id); reload() }, [reload])
  const markAllRead = useCallback(async () => { await api.notifications.markAllRead(); reload() }, [reload])
  return { items, unread: items.filter((n) => !n.is_read).length, markRead, markAllRead, reload }
}
