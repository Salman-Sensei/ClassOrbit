// How each notification type looks, and how its time is written.

import {
  Bell, BookOpen, CalendarCheck, CalendarClock, CalendarPlus, CalendarRange, CalendarSync, CalendarX, ClipboardCheck,
  ClipboardList, ClipboardX, DoorOpen, GraduationCap, Mail, UserCog, Users,
} from 'lucide-react'

const NEUTRAL = 'bg-raised text-muted'
const ACCENT = 'bg-accent/15 text-accent-text'
const OK = 'bg-ok/15 text-ok'
const DANGER = 'bg-danger/15 text-danger'

// The keys match the check constraint on notifications.type in the database.
const LOOK = {
  timetable_generated: { icon: CalendarPlus, tone: ACCENT },
  timetable_updated: { icon: CalendarSync, tone: ACCENT },
  timetable_published: { icon: CalendarCheck, tone: OK },
  timetable_withdrawn: { icon: CalendarX, tone: DANGER },
  timetable_deleted: { icon: CalendarX, tone: DANGER },
  class_created: { icon: ClipboardCheck, tone: OK },
  class_updated: { icon: ClipboardList, tone: ACCENT },
  class_deleted: { icon: ClipboardX, tone: DANGER },
  semester: { icon: CalendarRange, tone: NEUTRAL },
  teacher: { icon: Users, tone: NEUTRAL },
  room: { icon: DoorOpen, tone: NEUTRAL },
  course: { icon: BookOpen, tone: NEUTRAL },
  section: { icon: GraduationCap, tone: NEUTRAL },
  availability: { icon: CalendarClock, tone: NEUTRAL },
  account: { icon: UserCog, tone: ACCENT },
  message: { icon: Mail, tone: ACCENT },
  general: { icon: Bell, tone: NEUTRAL },
}
export const notificationLook = (type) => LOOK[type] ?? LOOK.general

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

export function relativeTime(value, now = new Date()) {
  const date = new Date(value)
  const minutes = Math.floor((now - date) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (days <= 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
}
