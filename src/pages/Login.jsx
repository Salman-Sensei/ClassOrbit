import { gsap } from 'gsap'
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, Mail, Moon, ShieldCheck, Sun, User } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { isDemo } from '../api/index.js'
import Logo from '../components/Logo.jsx'
import { Button, Field, IconInput, PasswordInput, useToast } from '../components/ui.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useTheme } from '../context/ThemeContext.jsx'
import { prefersReducedMotion } from '../hooks/useLenis.js'
import { errorMessage } from '../lib/utils.js'

const CAMPUS_PHOTO = {
  src: '/images/campus-hall.jpg',
  alt: 'Bahria University Karachi Campus main entrance',
}

const LAB_PHOTO = {
  src: '/images/engineering-hall.jpg',
  alt: 'BSE computer lab workstations at Bahria University Karachi',
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1024px)').matches : true,
  )
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 1024px)')
    if (!mq) return undefined
    const onChange = () => setDesktop(mq.matches)
    onChange()
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  return desktop
}

/** 0 = too short, 1 to 4 = weak to strong. Only a guide: the real rule is the 6 character minimum. */
function passwordScore(pw) {
  if (pw.length < 6) return 0
  let n = 1
  if (pw.length >= 10) n++
  if (/[a-z]/i.test(pw) && /\d/.test(pw)) n++
  if ((/[a-z]/.test(pw) && /[A-Z]/.test(pw)) || /[^A-Za-z0-9]/.test(pw)) n++
  return n
}

function PasswordMeter({ value }) {
  if (!value) return null
  const n = passwordScore(value)
  const label = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'][n]
  const color = ['bg-danger', 'bg-danger', 'bg-accent', 'bg-ok', 'bg-ok'][n]
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i < Math.max(n, 1) ? color : 'bg-line'}`} />)}
      </div>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  )
}

function SignInForm({ f, set, busy, onSubmit, onSwitch, showSwitch }) {
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="mb-6">
        <Logo size={36} />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.7rem]">Welcome back</h1>
      <p className="mt-1.5 text-sm text-muted">Sign in to view or manage your BSE timetable.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Field label="Email">
          {(id) => <IconInput id={id} icon={Mail} type="email" required autoComplete="email" placeholder="name@bahria.edu.pk" value={f.email} onChange={(e) => set('email', e.target.value)} />}
        </Field>
        <Field label="Password">
          {(id) => <PasswordInput id={id} required minLength={6} autoComplete="current-password" placeholder="Your password" value={f.password} onChange={(e) => set('password', e.target.value)} />}
        </Field>
        <Button type="submit" className="mt-2 w-full" loading={busy}>Sign in</Button>
      </form>

      {showSwitch && (
        <p className="mt-5 text-center text-sm text-muted">
          New student?{' '}
          <button type="button" onClick={() => onSwitch('up')} className="font-medium text-accent-text hover:underline">
            Create an account
          </button>
        </p>
      )}
    </div>
  )
}

function SignUpForm({ f, set, busy, onSubmit, onSwitch, showSwitch }) {
  return (
    <div className="mx-auto w-full max-w-sm">
      <div className="mb-6">
        <Logo size={36} />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.7rem]">Create account</h1>
      <p className="mt-1.5 text-sm text-muted">Register as a student to access your published section schedule.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-3.5">
        <Field label="Full name">
          {(id) => <IconInput id={id} icon={User} required autoComplete="name" placeholder="Your full name" value={f.name} onChange={(e) => set('name', e.target.value)} />}
        </Field>
        <Field label="Email">
          {(id) => <IconInput id={id} icon={Mail} type="email" required autoComplete="email" placeholder="name@bahria.edu.pk" value={f.email} onChange={(e) => set('email', e.target.value)} />}
        </Field>
        <Field label="Password" hint="At least 6 characters.">
          {(id) => (
            <>
              <PasswordInput id={id} required minLength={6} autoComplete="new-password" placeholder="Create a password" value={f.password} onChange={(e) => set('password', e.target.value)} />
              <PasswordMeter value={f.password} />
            </>
          )}
        </Field>
        <Button type="submit" className="mt-2 w-full" loading={busy}>Create account</Button>
      </form>

      {showSwitch && (
        <p className="mt-5 text-center text-sm text-muted">
          Already have an account?{' '}
          <button type="button" onClick={() => onSwitch('in')} className="font-medium text-accent-text hover:underline">
            Sign in
          </button>
        </p>
      )}
    </div>
  )
}

export default function Login() {
  const { user, signIn, signUp, demoSignIn } = useAuth()
  const { isDark, toggle } = useTheme()
  const toast = useToast()
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()

  const rootRef = useRef(null)
  const pageBgRef = useRef(null)
  const cardRef = useRef(null)
  const overlayRef = useRef(null)
  const overlayBgRef = useRef(null)
  const signInPaneRef = useRef(null)
  const signUpPaneRef = useRef(null)
  const mobileTrackRef = useRef(null)
  const mobilePillRef = useRef(null)

  const [mode, setMode] = useState('in')
  const prevModeRef = useRef(mode)
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [busy, setBusy] = useState(false)

  // Entrance choreography + slow background breath
  useLayoutEffect(() => {
    if (user || prefersReducedMotion() || !rootRef.current) return undefined
    const ctx = gsap.context(() => {
      gsap.from('.login-reveal', {
        y: 20,
        opacity: 0,
        duration: 0.75,
        ease: 'power4.out',
        stagger: 0.07,
        clearProps: 'transform,opacity',
      })
      if (overlayBgRef.current) {
        gsap.fromTo(overlayBgRef.current, { scale: 1.06 }, { scale: 1.01, duration: 16, ease: 'sine.inOut', repeat: -1, yoyo: true })
      }
      if (pageBgRef.current) {
        gsap.fromTo(pageBgRef.current, { scale: 1.05 }, { scale: 1.0, duration: 22, ease: 'sine.inOut', repeat: -1, yoyo: true })
      }
    }, rootRef)
    return () => ctx.revert()
  }, [user])

  // Horizontal sliding transition whenever mode or layout breakpoint changes
  useLayoutEffect(() => {
    if (user || isDemo) return undefined
    const reduced = prefersReducedMotion()
    const modeChanged = prevModeRef.current !== mode
    prevModeRef.current = mode
    const dur = modeChanged && !reduced ? 0.78 : 0

    if (isDesktop) {
      if (!overlayRef.current) return undefined
      const isUp = mode === 'up'
      const ctx = gsap.context(() => {
        gsap.to(overlayRef.current, {
          xPercent: isUp ? 0 : 100,
          duration: dur,
          ease: 'power4.inOut',
        })
        if (overlayBgRef.current) {
          gsap.to(overlayBgRef.current, {
            xPercent: isUp ? 4 : -4,
            duration: dur,
            ease: 'power4.inOut',
          })
        }
        const activePane = isUp ? signUpPaneRef.current : signInPaneRef.current
        if (activePane && dur > 0) {
          gsap.fromTo(
            activePane,
            { opacity: 0.35, x: isUp ? 28 : -28 },
            { opacity: 1, x: 0, duration: 0.65, delay: 0.14, ease: 'power3.out', clearProps: 'transform,opacity' },
          )
        }
      }, cardRef)
      return () => ctx.revert()
    }

    const ctx = gsap.context(() => {
      if (mobileTrackRef.current) {
        gsap.to(mobileTrackRef.current, {
          xPercent: mode === 'up' ? -50 : 0,
          duration: dur ? 0.55 : 0,
          ease: 'power3.inOut',
        })
      }
      if (mobilePillRef.current) {
        gsap.to(mobilePillRef.current, {
          xPercent: mode === 'up' ? 100 : 0,
          duration: dur ? 0.45 : 0,
          ease: 'power3.inOut',
        })
      }
    }, cardRef)
    return () => ctx.revert()
  }, [mode, isDesktop, user])

  // Subtle mouse depth parallax on the sliding campus overlay
  useLayoutEffect(() => {
    if (user || isDemo || !isDesktop || prefersReducedMotion()) return undefined
    const overlay = overlayRef.current
    const bg = overlayBgRef.current
    if (!overlay || !bg) return undefined

    const bgX = gsap.quickTo(bg, 'x', { duration: 0.75, ease: 'power3.out' })
    const bgY = gsap.quickTo(bg, 'y', { duration: 0.75, ease: 'power3.out' })

    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return
      const r = overlay.getBoundingClientRect()
      if (!r.width || !r.height) return
      const nx = ((e.clientX - r.left) / r.width - 0.5) * 2
      const ny = ((e.clientY - r.top) / r.height - 0.5) * 2
      bgX(-nx * 10)
      bgY(-ny * 8)
    }
    const onLeave = () => { bgX(0); bgY(0) }

    overlay.addEventListener('pointermove', onMove, { passive: true })
    overlay.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      overlay.removeEventListener('pointermove', onMove)
      overlay.removeEventListener('pointerleave', onLeave)
    }
  }, [isDesktop, user])

  // Subtle mouse depth parallax on the outer starry background
  useLayoutEffect(() => {
    if (user || prefersReducedMotion() || !rootRef.current || !pageBgRef.current) return undefined
    const root = rootRef.current
    const bg = pageBgRef.current
    const px = gsap.quickTo(bg, 'x', { duration: 1.1, ease: 'power3.out' })
    const py = gsap.quickTo(bg, 'y', { duration: 1.1, ease: 'power3.out' })
    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return
      const nx = (e.clientX / window.innerWidth - 0.5) * 2
      const ny = (e.clientY / window.innerHeight - 0.5) * 2
      px(-nx * 12)
      py(-ny * 8)
    }
    const onLeave = () => { px(0); py(0) }
    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerleave', onLeave, { passive: true })
    return () => {
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
    }
  }, [user])

  if (user) return <Navigate to="/app" replace />
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const submit = async (e, targetMode) => {
    e.preventDefault(); setBusy(true)
    try {
      if (targetMode === 'in') { await signIn(f.email, f.password); navigate('/app') }
      else {
        await signUp(f.email, f.password, f.name)
        toast.success('Account created. If email confirmation is on, check your inbox, then sign in.'); setMode('in')
      }
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const demo = async (role) => { await demoSignIn(role); navigate('/app') }

  return (
    <div ref={rootRef} className="relative flex min-h-screen flex-col overflow-hidden bg-[#070b12] px-4 py-6 sm:px-8 sm:py-8">
      {/* Rotated Starry Night railway viaduct backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          ref={pageBgRef}
          src="/images/login-bg.jpg"
          alt=""
          className="absolute -inset-6 h-[calc(100%+3rem)] w-[calc(100%+3rem)] max-w-none object-cover object-center will-change-transform"
        />
        <div
          className={`absolute inset-0 transition-colors duration-300 ${
            isDark ? 'bg-[#070c14]/65' : 'bg-[#0a1320]/45'
          }`}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'radial-gradient(circle at 50% 50%, transparent 25%, rgb(5 8 15 / 0.65) 100%)' }}
        />
      </div>

      <header className="login-reveal relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-3.5 py-1.5 text-sm text-white/90 backdrop-blur-md transition hover:border-white/30 hover:bg-black/55 hover:text-white"
        >
          <ArrowLeft size={15} /> Back to the overview
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-label={isDark ? 'Switch to paper theme' : 'Switch to slate theme'}
          className="grid size-9 place-items-center rounded-full border border-white/15 bg-black/40 text-white/90 backdrop-blur-md transition hover:border-white/30 hover:bg-black/55 hover:text-white"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      <main className="relative z-10 mx-auto my-auto flex w-full max-w-5xl items-center justify-center py-6">
        {isDemo ? (
          <div className="login-reveal grid w-full overflow-hidden rounded-3xl border border-line-strong/80 bg-surface lg:grid-cols-2" style={{ boxShadow: '0 32px 80px -20px rgb(0 0 0 / 0.72)' }}>
            <div className="flex flex-col justify-center p-7 sm:p-10">
              <div className="mb-6"><Logo size={38} /></div>
              <h1 className="text-2xl font-semibold">Sign in</h1>
              <p className="mt-1.5 text-sm text-muted">Demo mode: real BSE Fall 2026 data runs inside your browser.</p>
              <div className="mt-6 space-y-2.5">
                <Button className="w-full" icon={ShieldCheck} onClick={() => demo('coordinator')}>Enter as the student advisor</Button>
                <Button className="w-full" variant="outline" icon={GraduationCap} onClick={() => demo('faculty')}>Enter as faculty</Button>
                <Button className="w-full" variant="outline" icon={CalendarDays} onClick={() => demo('student')}>Enter as a BSE 1A student</Button>
              </div>
            </div>
            <div className="relative hidden min-h-[30rem] overflow-hidden bg-[#0c1312] lg:block">
              <img src={CAMPUS_PHOTO.src} alt={CAMPUS_PHOTO.alt} className="h-full w-full object-cover object-[50%_35%]" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute inset-x-7 bottom-7 text-white">
                <span className="inline-block h-1 w-6 rounded-full bg-accent" aria-hidden="true" />
                <p className="font-display mt-2 text-lg font-semibold">Bahria University Karachi</p>
                <p className="text-xs text-white/75">Department of Software Engineering</p>
              </div>
            </div>
          </div>
        ) : isDesktop ? (
          /* Desktop: classic luxury horizontal sliding auth card */
          <div
            ref={cardRef}
            className="login-reveal relative grid min-h-[37.5rem] w-full grid-cols-2 overflow-hidden rounded-3xl border border-line-strong/80 bg-surface"
            style={{ boxShadow: '0 32px 80px -20px rgb(0 0 0 / 0.72)' }}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-30 h-px bg-gradient-to-r from-transparent via-accent/65 to-transparent" />

            {/* Left Half: Sign In */}
            <div
              ref={signInPaneRef}
              inert={mode === 'up'}
              aria-hidden={mode === 'up'}
              className="flex flex-col justify-center px-10 py-10 xl:px-14"
            >
              <SignInForm f={f} set={set} busy={busy} onSubmit={(e) => submit(e, 'in')} onSwitch={setMode} showSwitch />
            </div>

            {/* Right Half: Create Account */}
            <div
              ref={signUpPaneRef}
              inert={mode === 'in'}
              aria-hidden={mode === 'in'}
              className="flex flex-col justify-center px-10 py-10 xl:px-14"
            >
              <SignUpForm f={f} set={set} busy={busy} onSubmit={(e) => submit(e, 'up')} onSwitch={setMode} showSwitch />
            </div>

            {/* Horizontal Sliding Campus Overlay Panel */}
            <div
              ref={overlayRef}
              className="absolute inset-y-0 left-0 z-20 w-1/2 overflow-hidden bg-[#0c1312] text-white"
            >
              <div
                ref={overlayBgRef}
                className="pointer-events-none absolute -inset-6 h-[calc(100%+3rem)] w-[calc(100%+3rem)] will-change-transform"
              >
                <img
                  src={CAMPUS_PHOTO.src}
                  alt={CAMPUS_PHOTO.alt}
                  className={`absolute inset-0 h-full w-full object-cover object-[50%_35%] transition-opacity duration-700 ease-in-out ${
                    mode === 'in' ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                <img
                  src={LAB_PHOTO.src}
                  alt={LAB_PHOTO.alt}
                  className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ease-in-out ${
                    mode === 'up' ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/30" />

              {/* Clean campus tag + sliding prompt */}
              <div className="relative z-10 flex h-full flex-col justify-between p-8 xl:p-10">
                <div className="inline-flex items-center gap-2.5 self-start rounded-full border border-white/20 bg-black/40 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md">
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                  <span>{mode === 'in' ? 'Bahria University Karachi Campus' : 'BSE Software Engineering Lab'}</span>
                </div>

                <div className="relative overflow-hidden">
                  <div
                    className={`transition-all duration-500 ease-out ${
                      mode === 'in' ? 'translate-x-0 opacity-100' : 'pointer-events-none absolute inset-0 -translate-x-6 opacity-0'
                    }`}
                  >
                    <h2 className="font-display text-3xl font-semibold leading-tight">New to ClassOrbit?</h2>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/80">
                      Create a student account to view your section’s published weekly timetable and download clean A4 prints.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMode('up')}
                      className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition hover:border-accent hover:bg-accent hover:text-accent-ink"
                    >
                      Create account <ArrowRight size={15} />
                    </button>
                  </div>

                  <div
                    className={`transition-all duration-500 ease-out ${
                      mode === 'up' ? 'translate-x-0 opacity-100' : 'pointer-events-none absolute inset-0 translate-x-6 opacity-0'
                    }`}
                  >
                    <h2 className="font-display text-3xl font-semibold leading-tight">Already registered?</h2>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/80">
                      Sign in with your university email to open your published schedule or manage the term draft.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMode('in')}
                      className="mt-6 inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-medium text-white backdrop-blur-md transition hover:border-accent hover:bg-accent hover:text-accent-ink"
                    >
                      <ArrowLeft size={15} /> Sign in
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Mobile / Tablet: compact campus visual + horizontal GSAP form slider */
          <div
            ref={cardRef}
            className="login-reveal relative w-full max-w-md overflow-hidden rounded-3xl border border-line-strong/80 bg-surface"
            style={{ boxShadow: '0 32px 80px -20px rgb(0 0 0 / 0.72)' }}
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#0c1312]">
              <img
                src={CAMPUS_PHOTO.src}
                alt={CAMPUS_PHOTO.alt}
                className={`absolute inset-0 h-full w-full object-cover object-[50%_35%] transition-opacity duration-500 ${
                  mode === 'in' ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <img
                src={LAB_PHOTO.src}
                alt={LAB_PHOTO.alt}
                className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
                  mode === 'up' ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <div className="absolute inset-x-4 bottom-3 text-white">
                <p className="font-display text-sm font-semibold leading-tight">
                  {mode === 'in' ? 'Bahria University Karachi' : 'BSE Computer Lab'}
                </p>
                <p className="text-[11px] text-white/75">Department of Software Engineering</p>
              </div>
            </div>

            <div className="p-6 sm:p-7">
              <div className="relative mb-6 grid grid-cols-2 rounded-xl border border-line bg-panel p-1 text-sm font-medium" role="tablist" aria-label="Account mode">
                <div
                  ref={mobilePillRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-surface shadow-sm"
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'in'}
                  onClick={() => setMode('in')}
                  className={`relative z-10 rounded-lg py-1.5 transition-colors ${mode === 'in' ? 'text-ink' : 'text-muted'}`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'up'}
                  onClick={() => setMode('up')}
                  className={`relative z-10 rounded-lg py-1.5 transition-colors ${mode === 'up' ? 'text-ink' : 'text-muted'}`}
                >
                  Create account
                </button>
              </div>

              <div className="overflow-hidden">
                <div ref={mobileTrackRef} className="flex w-[200%] items-start">
                  <div className="w-1/2 pr-3" inert={mode === 'up'} aria-hidden={mode === 'up'}>
                    <SignInForm f={f} set={set} busy={busy} onSubmit={(e) => submit(e, 'in')} onSwitch={setMode} showSwitch={false} />
                  </div>
                  <div className="w-1/2 pl-3" inert={mode === 'in'} aria-hidden={mode === 'in'}>
                    <SignUpForm f={f} set={set} busy={busy} onSubmit={(e) => submit(e, 'up')} onSwitch={setMode} showSwitch={false} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
