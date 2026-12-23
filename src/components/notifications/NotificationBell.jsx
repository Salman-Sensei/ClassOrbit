// The bell in the header and the panel it opens.

import { Bell, BellOff, CheckCheck, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNotifications } from '../../context/NotificationsContext.jsx'
import { notificationLook, relativeTime } from '../../lib/notifications.js'
import { cn } from '../../lib/utils.js'
import { Button, IconButton, Switch } from '../ui.jsx'

export default function NotificationBell() {
  const n = useNotifications()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)
  const titleId = useId()
  const pushId = useId()

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (e) => !root.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [open])

  const openItem = (item) => { n.markRead(item); setOpen(false); navigate(item.href) }

  return (
    // on phones the panel is placed against the header (full width), from "sm" up against the bell
    <div ref={root} className="sm:relative">
      <button ref={trigger} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog"
        aria-label={n.unread ? `Notifications, ${n.unread} unread` : 'Notifications'}
        className={cn('relative grid size-9 place-items-center rounded-lg transition hover:bg-raised hover:text-ink', open ? 'bg-raised text-ink' : 'text-muted')}>
        <Bell size={18} />
        {n.unread > 0 && (
          <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-none text-accent-ink">
            {n.unread > 99 ? '99+' : n.unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-labelledby={titleId} style={{ boxShadow: 'var(--shadow)' }}
          className="absolute inset-x-3 top-full z-40 mt-2 flex max-h-[min(40rem,calc(100dvh-6rem))] flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface sm:left-auto sm:right-0 sm:w-[26rem]">
          <div className="flex items-center justify-between gap-2 border-b border-line py-3 pl-4 pr-2">
            <div>
              <h2 id={titleId} className="font-semibold leading-tight">Notifications</h2>
              <p className={cn('text-xs', n.unread ? 'text-accent-text' : 'text-muted')}>{n.unread ? `${n.unread} unread` : 'Nothing new'}</p>
            </div>
            {n.items.length > 0 && (
              <div className="flex">
                {n.unread > 0 && <Button size="sm" variant="ghost" icon={CheckCheck} className="px-2" onClick={n.markAllRead}>Mark all read</Button>}
                <Button size="sm" variant="ghost" icon={Trash2} className="px-2 text-danger hover:text-danger" onClick={n.removeAll}>Delete all</Button>
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {n.status === 'loading' ? <Skeleton />
              : n.status === 'error' ? (
                <Message icon={BellOff} title="Could not load notifications"><Button size="sm" variant="outline" onClick={n.reload}>Try again</Button></Message>
              ) : n.items.length === 0 ? (
                <Message icon={Bell} title="You're all caught up"><p className="text-sm text-muted">Timetable and class changes show up here as they happen.</p></Message>
              ) : (
                <>
                  <ul>{n.items.map((item) => <Item key={item.id} item={item} onOpen={() => openItem(item)} onDelete={() => n.remove(item)} />)}</ul>
                  {n.hasMore && <div className="grid place-items-center p-2"><Button size="sm" variant="ghost" onClick={n.loadMore}>Show older</Button></div>}
                </>
              )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line bg-panel px-4 py-3">
            <label htmlFor={pushId}>
              <span className="block text-sm font-medium">Push notifications</span>
              <span className="block text-xs text-muted">{n.push.supported ? 'On this browser, even when ClassOrbit is closed' : 'Not available in this browser'}</span>
            </label>
            <Switch id={pushId} checked={n.push.enabled} disabled={!n.push.supported || n.push.busy} onChange={n.togglePush} />
          </div>
        </div>
      )}
    </div>
  )
}

function Item({ item, onOpen, onDelete }) {
  const { icon: Icon, tone } = notificationLook(item.type)
  return (
    <li className={cn('group relative flex items-start gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-raised/60', !item.is_read && 'bg-accent/5')}>
      <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', tone)}><Icon size={16} /></span>
      {/* the ::after makes the whole row clickable while the delete button stays a separate control */}
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left after:absolute after:inset-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn('text-sm', item.is_read ? 'text-muted' : 'font-semibold')}>{item.title}{!item.is_read && <span className="sr-only"> (unread)</span>}</span>
          <time dateTime={item.created_at} className="shrink-0 text-xs text-muted">{relativeTime(item.created_at)}</time>
        </span>
        {item.body && <span className="mt-0.5 line-clamp-3 text-[0.8rem] leading-snug text-muted">{item.body}</span>}
      </button>
      <span className="relative z-[1] flex shrink-0 flex-col items-center">
        <IconButton icon={Trash2} label={`Delete notification: ${item.title}`} onClick={onDelete}
          className="-mr-2 -mt-1 size-7 [&_svg]:size-3.5 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100" />
        {!item.is_read && <span aria-hidden="true" className="-mr-2 mt-1 size-2 rounded-full bg-accent" />}
      </span>
    </li>
  )
}

function Message({ icon: Icon, title, children }) {
  return (
    <div className="grid place-items-center gap-2 px-6 py-14 text-center">
      <Icon size={26} className="text-faint" />
      <h3 className="font-semibold">{title}</h3>
      {children}
    </div>
  )
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading notifications">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex animate-pulse gap-3 border-b border-line px-4 py-3.5 last:border-0">
          <span className="size-8 rounded-full bg-raised" />
          <span className="flex-1 space-y-2"><span className="block h-3.5 w-3/4 rounded bg-raised" /><span className="block h-3 rounded bg-raised" /></span>
        </div>
      ))}
    </div>
  )
}
