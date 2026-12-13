import {
  Bell, BookOpen, CalendarClock, CalendarDays, CalendarRange, ClipboardList, Cog, DoorOpen, GraduationCap,
  LayoutDashboard, LayoutGrid, LogOut, Mail, Menu, MousePointerClick, Moon, Send, Settings, ShieldCheck, Sun,
  UserCog, Users, X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useData } from '../context/DataContext.jsx'
import { useTheme } from '../context/ThemeContext.jsx'
import { useNotifications } from '../hooks/useNotifications.js'
import { cn, initials } from '../lib/utils.js'
import Logo from './Logo.jsx'
import { Badge, IconButton, Select, Spinner, useToast } from './ui.jsx'

const NAV = {
  coordinator: [
    { heading: null, items: [{ to: '/app', label: 'Overview', icon: LayoutDashboard, end: true }] },
    {
      heading: 'Set up the term',
      items: [
        { to: '/app/semesters', label: 'Semesters', icon: CalendarRange },
        { to: '/app/offerings', label: 'Offerings', icon: ClipboardList },
        { to: '/app/teachers', label: 'Teachers', icon: Users },
        { to: '/app/availability', label: 'Availability', icon: CalendarClock },
        { to: '/app/rooms', label: 'Rooms and labs', icon: DoorOpen },
        { to: '/app/courses', label: 'Courses', icon: BookOpen },
        { to: '/app/sections', label: 'Sections', icon: GraduationCap },
      ],
    },
    {
      heading: 'Timetable',
      items: [
        { to: '/app/generate', label: 'Generate', icon: Cog },
        { to: '/app/editor', label: 'Edit draft', icon: MousePointerClick },
        { to: '/app/report', label: 'Clash report', icon: ShieldCheck },
        { to: '/app/publish', label: 'Publish', icon: Send },
        { to: '/app/views', label: 'Browse views', icon: LayoutGrid },
      ],
    },
    { heading: 'Admin', items: [{ to: '/app/users', label: 'People', icon: UserCog }] },
  ],
  faculty: [
    { heading: null, items: [
      { to: '/app/my', label: 'My timetable', icon: CalendarDays },
      { to: '/app/contact', label: 'Contact advisor', icon: Mail },
    ] },
  ],
  student: [
    { heading: null, items: [
      { to: '/app/my', label: 'My timetable', icon: CalendarDays },
      { to: '/app/contact', label: 'Contact advisor', icon: Mail },
    ] },
  ],
}

export default function AppShell() {
  const { profile, role, signOut } = useAuth()
  const data = useData()
  const { isDark, toggle } = useTheme()
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const notifications = useNotifications(() => toast.info('A new timetable was published.'))

  const groups = NAV[role] ?? []
  const { pathname } = useLocation()
  // the browser tab says where you are
  useEffect(() => {
    const item = groups.flatMap((g) => g.items).find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)))
    document.title = `${item ? item.label : 'Workspace'} · ClassOrbit`
  }, [pathname, groups])
  const leave = async () => { await signOut(); navigate('/') }

  const sidebar = (
    <nav className="flex h-full flex-col gap-5 overflow-y-auto p-4" aria-label="Main">
      <Link to="/" className="flex items-center gap-2.5 px-2 pb-2" aria-label="ClassOrbit home">
        <Logo size={34} />
      </Link>
      {groups.map((g, i) => (
        <div key={i}>
          {g.heading && <p className="mb-1.5 px-3 text-xs font-medium text-faint">{g.heading}</p>}
          <ul className="space-y-0.5">
            {g.items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end} onClick={() => setOpen(false)}
                  className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition',
                    isActive ? 'bg-raised font-medium text-ink' : 'text-muted hover:bg-raised hover:text-ink')}>
                  <Icon size={17} /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )

  return (
    <div className="flex min-h-screen">
      <a href="#app-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink">Skip to content</a>
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 border-r border-line bg-panel lg:block">{sidebar}</aside>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-line bg-panel">
            <div className="absolute right-2 top-2"><IconButton icon={X} label="Close menu" onClick={() => setOpen(false)} /></div>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/85 px-4 py-2.5 backdrop-blur sm:px-6">
          <IconButton icon={Menu} label="Open menu" className="lg:hidden" onClick={() => setOpen(true)} />
          {data.raw && role === 'coordinator' && (
            <Select aria-label="Semester" value={data.semesterId ?? ''} onChange={(e) => data.setSemesterId(Number(e.target.value))} className="h-9 w-44">
              {data.raw.semesters.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_active ? ' (active)' : ''}</option>)}
            </Select>
          )}
          {data.semester && role !== 'coordinator' && <Badge tone="lagoon">{data.semester.name}</Badge>}
          <div className="ml-auto flex items-center gap-1">
            <IconButton icon={isDark ? Sun : Moon} label={isDark ? 'Switch to paper theme' : 'Switch to slate theme'} onClick={toggle} />
            <NavLink to="/app/notifications" className="relative grid size-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink" aria-label={`Notifications, ${notifications.unread} unread`}>
              <Bell size={18} />
              {notifications.unread > 0 && <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-accent text-[10px] font-bold text-accent-ink">{notifications.unread}</span>}
            </NavLink>
            <NavLink to="/app/settings" className="ml-1 flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-raised" aria-label="Settings">
              <span className="grid size-8 place-items-center rounded-full bg-raised text-xs font-semibold">{initials(profile?.full_name)}</span>
              <span className="hidden text-left text-sm leading-tight md:block">{profile?.full_name}<br /><span className="text-xs text-muted">{role}</span></span>
            </NavLink>
            <IconButton icon={LogOut} label="Sign out" onClick={leave} />
          </div>
        </header>

        <main id="app-main" className="print-area mx-auto w-full max-w-[88rem] flex-1 px-4 py-6 sm:px-6">
          {data.loading ? <Spinner label="Loading the department data" /> : data.error ? <p className="text-danger">Could not load data: {data.error.message}</p> : <Outlet />}
        </main>
      </div>
    </div>
  )
}
