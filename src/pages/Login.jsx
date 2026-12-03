import { ArrowLeft, CalendarDays, GraduationCap, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { isDemo } from '../api/index.js'
import Logo from '../components/Logo.jsx'
import { Button, Card, Field, Input, useToast } from '../components/ui.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { errorMessage } from '../lib/utils.js'

export default function Login() {
  const { user, signIn, signUp, demoSignIn } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [mode, setMode] = useState('in')
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to="/app" replace />
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      if (mode === 'in') { await signIn(f.email, f.password); navigate('/app') }
      else {
        await signUp(f.email, f.password, f.name)
        toast.success('Account created. If email confirmation is on, check your inbox, then sign in.'); setMode('in')
      }
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const demo = async (role) => { await demoSignIn(role); navigate('/app') }

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={15} /> Back to the overview</Link>
        <div className="mb-5"><Logo size={40} /></div>
        <Card className="p-6">
          <h1 className="text-2xl font-semibold">{mode === 'in' ? 'Sign in' : 'Create a student account'}</h1>
          <p className="mt-1 text-sm text-muted">Faculty and students see the published timetable. The advisor builds it.</p>
          {isDemo ? (
            <div className="mt-5 space-y-2.5">
              <p className="rounded-lg bg-raised p-3 text-sm text-muted">Demo mode: no Supabase keys are set, so the real BSE Fall 2026 data runs inside this browser. Pick a role.</p>
              <Button className="w-full" icon={ShieldCheck} onClick={() => demo('coordinator')}>Enter as the student advisor</Button>
              <Button className="w-full" variant="outline" icon={GraduationCap} onClick={() => demo('faculty')}>Enter as faculty</Button>
              <Button className="w-full" variant="outline" icon={CalendarDays} onClick={() => demo('student')}>Enter as a BSE 1A student</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-5 space-y-4">
              {mode === 'up' && <Field label="Full name">{(id) => <Input id={id} required value={f.name} onChange={(e) => set('name', e.target.value)} />}</Field>}
              <Field label="Email">{(id) => <Input id={id} type="email" required autoComplete="email" value={f.email} onChange={(e) => set('email', e.target.value)} />}</Field>
              <Field label="Password" hint={mode === 'up' ? 'At least 6 characters.' : undefined}>{(id) => <Input id={id} type="password" required minLength={6} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => set('password', e.target.value)} />}</Field>
              <Button type="submit" className="w-full" loading={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</Button>
              <button type="button" onClick={() => setMode(mode === 'in' ? 'up' : 'in')} className="w-full text-center text-sm text-muted hover:text-ink">
                {mode === 'in' ? 'New student? Create an account' : 'Already have an account? Sign in'}
              </button>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}
