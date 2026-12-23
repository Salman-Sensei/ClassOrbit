// One-time invitation to switch push on. It goes away for good once it is dismissed or answered.

import { BellRing, X } from 'lucide-react'
import { useState } from 'react'
import { useNotifications } from '../../context/NotificationsContext.jsx'
import { Button, IconButton } from '../ui.jsx'

const DISMISSED = 'classorbit-push-banner-dismissed'

export default function PushBanner() {
  const { push, togglePush } = useNotifications()
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) === 'true')
  if (dismissed || !push.supported || push.enabled || push.busy || Notification.permission === 'denied') return null

  const dismiss = () => { localStorage.setItem(DISMISSED, 'true'); setDismissed(true) }
  return (
    <div role="region" aria-label="Push notifications" className="no-print mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-line-strong bg-surface px-4 py-3 text-sm">
      <BellRing size={18} className="shrink-0 text-accent-text" />
      <p className="min-w-48 flex-1">Hear about timetable changes straight away, even when ClassOrbit is closed.</p>
      <Button size="sm" onClick={togglePush}>Turn on push</Button>
      <IconButton icon={X} label="Dismiss" onClick={dismiss} />
    </div>
  )
}
