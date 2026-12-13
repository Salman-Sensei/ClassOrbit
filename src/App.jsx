// Routes. The landing page is public; everything under /app needs a signed-in user,
// and the coordinator pages need the coordinator role.

import { lazy, Suspense } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell.jsx'
import { Button, Spinner } from './components/ui.jsx'
import { useAuth } from './context/AuthContext.jsx'

const Landing = lazy(() => import('./pages/Landing.jsx'))
const Login = lazy(() => import('./pages/Login.jsx'))
const Dashboard = lazy(() => import('./pages/app/Dashboard.jsx'))
const Reference = lazy(() => import('./pages/app/Reference.jsx'))
const Offerings = lazy(() => import('./pages/app/Offerings.jsx'))
const Availability = lazy(() => import('./pages/app/Availability.jsx'))
const Generate = lazy(() => import('./pages/app/Generate.jsx'))
const Editor = lazy(() => import('./pages/app/Editor.jsx'))
const Report = lazy(() => import('./pages/app/Report.jsx'))
const Publish = lazy(() => import('./pages/app/Publish.jsx'))
const Views = lazy(() => import('./pages/app/Views.jsx'))
const My = lazy(() => import('./pages/app/My.jsx'))
const misc = (name) => lazy(() => import('./pages/app/Misc.jsx').then((m) => ({ default: m.default[name] })))
const Users = misc('Users')
const Contact = misc('Contact')
const Notifications = misc('Notifications')
const Settings = misc('Settings')

function Protected({ children, coordinatorOnly }) {
  const { user, loading, isCoordinator } = useAuth()
  if (loading) return <Spinner label="Checking your session" />
  if (!user) return <Navigate to="/login" replace />
  if (coordinatorOnly && !isCoordinator) return <Navigate to="/app/my" replace />
  return children
}

function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <h1 className="text-4xl font-semibold">Page not found</h1>
        <p className="mt-2 text-muted">The address does not exist.</p>
        <Link to="/" className="mt-6 inline-block"><Button>Back to home</Button></Link>
      </div>
    </div>
  )
}

function Home() {
  const { isCoordinator } = useAuth()
  return isCoordinator ? <Dashboard /> : <Navigate to="/app/my" replace />
}

export default function App() {
  const C = ({ children }) => <Protected coordinatorOnly>{children}</Protected>
  return (
    <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<Protected><AppShell /></Protected>}>
          <Route index element={<Home />} />
          <Route path="semesters" element={<C><Reference kind="semesters" /></C>} />
          <Route path="teachers" element={<C><Reference kind="teachers" /></C>} />
          <Route path="rooms" element={<C><Reference kind="rooms" /></C>} />
          <Route path="courses" element={<C><Reference kind="courses" /></C>} />
          <Route path="sections" element={<C><Reference kind="sections" /></C>} />
          <Route path="offerings" element={<C><Offerings /></C>} />
          <Route path="availability" element={<C><Availability /></C>} />
          <Route path="generate" element={<C><Generate /></C>} />
          <Route path="editor" element={<C><Editor /></C>} />
          <Route path="report" element={<C><Report /></C>} />
          <Route path="publish" element={<C><Publish /></C>} />
          <Route path="views" element={<C><Views /></C>} />
          <Route path="users" element={<C><Users /></C>} />
          <Route path="my" element={<My />} />
          <Route path="contact" element={<Contact />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
