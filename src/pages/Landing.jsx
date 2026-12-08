// Landing page. One idea: a timetable assembling itself while you scroll.
//   hero   - 3D blocks fly into a 5 x 9 week (three.js), headline changes in three steps (GSAP ScrollTrigger)
//   board  - the features as blocks on a mini timetable
//   proof  - runs the real scheduler on the real BSE Fall 2026 data, in your browser
//   steps  - the four things the advisor does
// Smooth scrolling comes from Lenis.

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight, CalendarCheck, Check, Cog, GraduationCap, MousePointerClick, Moon, Play, Send, ShieldCheck, Sun, Table2 } from 'lucide-react'
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Logo from '../components/Logo.jsx'
import FeatureBoard from '../components/landing/FeatureBoard.jsx'
import { Button } from '../components/ui.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useTheme } from '../context/ThemeContext.jsx'
import { prefersReducedMotion, useLenis } from '../hooks/useLenis.js'
import Marquee from '../components/landing/Marquee.jsx'
import PaperWorld from '../components/landing/PaperWorld.jsx'

gsap.registerPlugin(ScrollTrigger)
const HeroScene = lazy(() => import('../components/landing/HeroScene.jsx'))

const webglOk = () => {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

const loadProofDeps = () =>
  Promise.all([
    import('../api/seedDataset.js'),
    import('../api/mapInput.js'),
    import('../scheduler/index.js'),
    import('../components/timetable/TimetableGrid.jsx'),
  ])

const FALLBACK_BLOCKS = [
  { col: 1, row: 1, span: 2, hue: 176, label: 'SEN-311' },
  { col: 1, row: 4, span: 3, hue: 38, label: 'DSA Lab' },
  { col: 2, row: 2, span: 2, hue: 212, label: 'SRE' },
  { col: 2, row: 6, span: 2, hue: 286, label: 'Elective' },
  { col: 3, row: 1, span: 3, hue: 8, label: 'OS Lab' },
  { col: 3, row: 5, span: 2, hue: 130, label: 'AI' },
  { col: 4, row: 2, span: 2, hue: 194, label: 'HCI' },
  { col: 4, row: 5, span: 3, hue: 342, label: 'Web Lab' },
  { col: 5, row: 1, span: 2, hue: 52, label: 'Calc' },
  { col: 5, row: 6, span: 2, hue: 158, label: 'FYP' },
]

function HeroFallback() {
  return (
    <div className="pointer-events-none flex h-full w-full items-start justify-center px-6 pt-20 min-[900px]:items-center min-[900px]:justify-end min-[900px]:pr-[6vw] min-[900px]:pt-0" aria-hidden="true">
      <div className="w-full max-w-md rounded-2xl border border-line-strong bg-surface/90 p-3 shadow-2xl">
        <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted">
          <span>BSE Fall 2026 · 5 × 9 grid</span>
          <span className="text-ok">0 clashes</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5" style={{ gridTemplateRows: 'repeat(8, 1.65rem)' }}>
          {FALLBACK_BLOCKS.map((b) => (
            <div
              key={`${b.col}-${b.row}`}
              className="flex items-center rounded-md px-2 text-[11px] font-semibold"
              style={{
                gridColumn: b.col,
                gridRow: `${b.row} / span ${b.span}`,
                background: `hsl(${b.hue} 55% var(--course-bg-l))`,
                boxShadow: `inset 3px 0 0 hsl(${b.hue} 75% var(--course-l))`,
              }}
            >
              <span className="truncate">{b.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Hero({ appPath, appLabel }) {
  const { isDark } = useTheme()
  const wrap = useRef(null)
  const reduced = prefersReducedMotion()
  const progress = useRef(reduced ? 1 : 0)
  const lines = useRef([])
  const hint = useRef(null)
  const [active, setActive] = useState(true)
  const [glOk, setGlOk] = useState(webglOk)

  useEffect(() => {
    const el = wrap.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useLayoutEffect(() => {
    const show = (el, v, interactive) => {
      if (!el) return
      el.style.opacity = v
      el.style.transform = `translateY(${(1 - v) * 20}px)`
      el.style.visibility = v > 0.01 ? 'visible' : 'hidden'
      el.style.pointerEvents = interactive ? 'auto' : 'none'
      el.inert = !interactive
      el.setAttribute('aria-hidden', String(!interactive))
    }

    if (reduced) {
      progress.current = 1
      show(lines.current[0], 1, true)
      show(lines.current[1], 0, false)
      show(lines.current[2], 0, false)
      return undefined
    }

    // Overlapping headline stages: [fade in start, full opacity, fade out start, gone]
    const stages = [[-1, -0.5, 0.22, 0.34], [0.26, 0.36, 0.58, 0.68], [0.64, 0.74, 2, 3]]
    const apply = (p) => {
      stages.forEach(([a, b, c, d], i) => {
        const v = p < b ? Math.max(0, (p - a) / (b - a)) : p > c ? Math.max(0, 1 - (p - c) / (d - c)) : 1
        show(lines.current[i], v, v > 0.55)
      })
      if (hint.current) hint.current.style.opacity = Math.max(0, 1 - p * 10)
    }

    apply(0)
    const trigger = ScrollTrigger.create({
      trigger: wrap.current,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        progress.current = self.progress
        apply(self.progress)
      },
    })
    return () => trigger.kill()
  }, [reduced])

  return (
    <section ref={wrap} style={{ height: reduced ? '100svh' : '420svh' }} aria-label="Introduction">
      <div className="hero-stage">
        <div className="hero-halo" aria-hidden="true" />
        {glOk ? (
          <SceneBoundary fallback={<HeroFallback />}>
            <div className="absolute inset-0">
              <Suspense fallback={null}>
                <HeroScene progress={progress} dark={isDark} active={active} reducedMotion={reduced} onContextLost={() => setGlOk(false)} />
              </Suspense>
            </div>
          </SceneBoundary>
        ) : (
          <HeroFallback />
        )}

        <div className="hero-copy">
          <div className="hero-stages">
            <div ref={(el) => (lines.current[0] = el)} className="hero-line">
              <h1 className="text-[clamp(2.3rem,5vw,4.2rem)] font-semibold leading-[0.98]">Hundreds of classes. Five days. Nine periods.</h1>
              <p className="mt-4 max-w-md text-lg text-muted">
                The BSE department builds this puzzle twice a year, by hand. {reduced ? 'See how ClassOrbit solves it.' : 'Scroll and watch it solve.'}
              </p>
              {reduced && (
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to={appPath}><Button icon={Play}>{appLabel === 'Open workspace' ? appLabel : 'Try the demo'}</Button></Link>
                  <a href="#board"><Button variant="outline">See what it does</Button></a>
                </div>
              )}
            </div>

            <div ref={(el) => (lines.current[1] = el)} className="hero-line">
              <h2 className="text-[clamp(2rem,4.6vw,3.6rem)] font-semibold leading-[1.02]">No teacher, room or section is ever in two places at once.</h2>
              <p className="mt-4 max-w-md text-lg text-muted">Labs stay in three-period blocks. Combined classes and parallel electives share their slots.</p>
            </div>

            <div ref={(el) => (lines.current[2] = el)} className="hero-line">
              <h2 className="text-[clamp(2rem,4.6vw,3.6rem)] font-semibold leading-[1.02]">The advisor reviews it, moves a class with a click, and publishes.</h2>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to={appPath}><Button icon={Play}>{appLabel === 'Open workspace' ? appLabel : 'Try the demo'}</Button></Link>
                <a href="#board"><Button variant="outline">See what it does</Button></a>
              </div>
            </div>
          </div>
        </div>

        {!reduced && (
          <div ref={hint} className="pointer-events-none absolute bottom-5 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1.5 text-xs tracking-wide text-muted md:flex">
            <div className="scroll-line-track" aria-hidden="true"><div className="scroll-line-drop" /></div>
            <span>Scroll</span>
          </div>
        )}
      </div>
    </section>
  )
}

function AnimatedNum({ value, runId, suffix = '' }) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0))

  useEffect(() => {
    if (prefersReducedMotion() || value === 0) {
      setShown(value)
      return undefined
    }
    let raf = 0
    const start = performance.now()
    const dur = 420
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(Math.round(value * eased))
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, runId])

  return <>{shown}{suffix}</>
}

/** Runs the real scheduler on the real Fall 2026 data, right here. */
function Proof({ appPath }) {
  const [out, setOut] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [selectedSectionId, setSelectedSectionId] = useState(null)

  const run = async () => {
    setBusy(true)
    setErr('')
    try {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const [{ buildRawDataset }, { buildSchedulerInput }, { findClashes, generateTimetable }, { default: TimetableGrid }] = await loadProofDeps()
      const raw = buildRawDataset()
      const input = buildSchedulerInput(raw, 1)
      const result = generateTimetable(input)
      const clashes = findClashes(result.placements).length
      const sectionList = input.sections.map((s) => ({ id: s.id, name: s.name }))
      setSelectedSectionId((prev) => (sectionList.some((s) => s.id === prev) ? prev : sectionList[0]?.id ?? null))
      setOut((prev) => ({
        runId: (prev?.runId ?? 0) + 1,
        offerings: input.offerings.length,
        teachers: raw.teachers.length,
        rooms: raw.rooms.length,
        sections: input.sections.length,
        placed: result.stats.placedUnits,
        total: result.stats.totalUnits,
        ms: result.stats.ms,
        clashes,
        placements: result.placements,
        sectionList,
        TimetableGrid,
      }))
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not run the scheduler.')
    } finally {
      setBusy(false)
    }
  }

  const cells = out
    ? [
        { label: 'offerings', node: <AnimatedNum value={out.offerings} runId={out.runId} /> },
        { label: 'teachers', node: <AnimatedNum value={out.teachers} runId={out.runId} /> },
        { label: 'rooms and labs', node: <AnimatedNum value={out.rooms} runId={out.runId} /> },
        { label: 'sections', node: <AnimatedNum value={out.sections} runId={out.runId} /> },
        { label: 'units placed', node: <><AnimatedNum value={out.placed} runId={out.runId} /> / {out.total}</> },
        { label: 'to generate', node: <AnimatedNum value={out.ms} runId={out.runId} suffix=" ms" /> },
        { label: out.clashes === 1 ? 'clash found' : 'clashes found', node: <AnimatedNum value={out.clashes} runId={out.runId} />, ok: out.clashes === 0 },
      ]
    : []

  const activeSection = out?.sectionList.find((s) => s.id === selectedSectionId)
  const previewPlacements = out && selectedSectionId
    ? out.placements.filter((p) => p.sectionIds.includes(selectedSectionId))
    : []
  const PreviewGrid = out?.TimetableGrid

  return (
    <section id="proof" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-28">
      <div className="grid items-start gap-12 lg:grid-cols-[1fr_1.1fr]">
        <div className="reveal-head">
          <h2 className="text-4xl font-semibold leading-tight">Do not take our word for it. Run it.</h2>
          <p className="mt-4 max-w-md text-lg text-muted">
            This button loads the real BSE Fall 2026 offerings from the department PDF and runs the same scheduler the app uses, here in your browser, with a separate clash check afterwards.
          </p>

          <div className="mt-6">
            <Button
              icon={Cog}
              loading={busy}
              onMouseEnter={() => { loadProofDeps() }}
              onFocus={() => { loadProofDeps() }}
              onClick={run}
            >
              {out ? 'Run it again' : 'Generate Fall 2026'}
            </Button>
          </div>
          {err && <p className="mt-3 text-sm text-danger" role="alert">{err}</p>}
        </div>

        <div className="grid min-h-48 grid-cols-2 gap-3 sm:grid-cols-3" aria-live="polite">
          {out ? (
            cells.map((cell, i) => (
              <div
                key={`${out.runId}-${cell.label}`}
                className={`rounded-2xl border bg-surface p-4 transition-colors ${
                  cell.ok ? 'border-ok/45' : 'border-line'
                }`}
                style={{ animation: `pop .45s ${i * 0.04}s both`, boxShadow: 'var(--shadow)' }}
              >
                <div className={`font-display text-3xl font-semibold ${cell.ok ? 'text-ok' : ''}`}>{cell.node}</div>
                <div className="text-sm text-muted">{cell.label}</div>
              </div>
            ))
          ) : (
            <div className="col-span-full grid place-items-center rounded-2xl border border-dashed border-line-strong/80 p-8 text-muted">
              The numbers appear here.
            </div>
          )}
        </div>
      </div>

      {out && PreviewGrid && (
        <div className="mt-10 rounded-2xl border border-line bg-surface p-5" style={{ animation: 'pop .45s .12s both', boxShadow: 'var(--shadow)' }}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h3 className="text-lg font-semibold">{activeSection ? activeSection.name : 'Section preview'}</h3>
              <Link to={appPath} className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline">
                Open editor <ArrowRight size={12} />
              </Link>
            </div>
            <select
              aria-label="Choose section preview"
              value={selectedSectionId ?? ''}
              onChange={(e) => setSelectedSectionId(Number(e.target.value))}
              className="h-9 rounded-lg border border-line-strong bg-raised px-3 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {out.sectionList.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <PreviewGrid
            placements={previewPlacements}
            rowHeight="3.05rem"
            describe={(p) => ({
              title: p.groupLabel ? `${p.courseTitle} (${p.groupLabel})` : p.courseTitle,
              lines: [
                p.teacherNames.map((n) => n.replace(/^(Engr|Dr|Sir|Ms)\s/, '')).join(' / '),
                p.roomName,
              ].filter(Boolean),
            })}
          />
        </div>
      )}
    </section>
  )
}

const STEPS = [
  { icon: Table2, title: 'Set up the term', text: 'Offerings, teachers, rooms, sections and blocked periods. The Fall 2026 data is already loaded.' },
  { icon: Cog, title: 'Generate', text: 'One click makes a complete draft and lists anything it could not place, with the reason.' },
  { icon: MousePointerClick, title: 'Adjust', text: 'Click a class, click a green slot. Lock the ones you like before generating again.' },
  { icon: Send, title: 'Publish', text: 'Faculty and students see their own timetable and get a notification.' },
]

function Steps() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-28">
      <h2 className="reveal-head mb-10 text-4xl font-semibold">The advisor does four things</h2>
      <ol className="steps-grid grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4" style={{ boxShadow: 'var(--shadow)' }}>
        {STEPS.map((s, i) => (
          <li key={s.title} className="step-card spotlight group bg-surface p-7 transition-colors duration-200 hover:bg-raised/60">
            <div className="flex items-center justify-between">
              <s.icon size={22} className="text-accent transition-transform duration-300 group-hover:-translate-y-0.5" />
              <span className="font-display text-xs font-semibold tracking-wider text-muted">0{i + 1}</span>
            </div>
            <h3 className="mt-5 text-xl font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

const ROLES = [
  { icon: ShieldCheck, who: 'Student advisor', points: ['Sets up offerings, teachers, rooms and blocked periods', 'Generates, edits with clicks, checks clashes', 'Publishes a version and can go back to older ones'] },
  { icon: GraduationCap, who: 'Faculty', points: ['Sees only their own classes, with sections and rooms', 'Gets a notification when a new version is published', 'Writes to the advisor from inside the app'] },
  { icon: CalendarCheck, who: 'Students', points: ['See only their own section, with teachers and rooms', 'Download the week as a PDF or print it', 'Cannot see drafts. The database enforces this'] },
]

function Roles() {
  return (
    <section id="roles" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-28">
      <div className="reveal-head">
        <h2 className="mb-3 text-4xl font-semibold">One timetable, three views</h2>
        <p className="mb-10 max-w-xl text-lg text-muted">Access is decided by the database, not by hiding buttons.</p>
      </div>
      <div className="roles-grid grid gap-5 md:grid-cols-3">
        {ROLES.map((r) => (
          <div
            key={r.who}
            className="role-card spotlight rounded-2xl border border-line bg-surface p-7 transition duration-300 hover:-translate-y-0.5 hover:border-line-strong"
            style={{ boxShadow: 'var(--shadow)' }}
          >
            <r.icon size={22} className="text-lagoon" />
            <h3 className="mt-5 text-xl font-semibold">{r.who}</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-muted">
              {r.points.map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <Check size={15} className="mt-0.5 shrink-0 text-lagoon" aria-hidden="true" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function Landing() {
  useLenis()
  const { isDark, toggle } = useTheme()
  const { user } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  const pageRef = useRef(null)

  const appPath = user ? '/app' : '/login'
  const appLabel = user ? 'Open workspace' : 'Open the app'

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined
    const ctx = gsap.context(() => {
      ScrollTrigger.batch('.reveal-head', {
        start: 'top 88%',
        once: true,
        onEnter: (els) => gsap.fromTo(els, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65, ease: 'power3.out', stagger: 0.08, clearProps: 'transform,opacity' }),
      })

      ScrollTrigger.batch('.step-card', {
        start: 'top 88%',
        once: true,
        onEnter: (els) => gsap.fromTo(els, { y: 20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', stagger: 0.07, clearProps: 'transform,opacity' }),
      })

      ScrollTrigger.batch('.role-card', {
        start: 'top 88%',
        once: true,
        onEnter: (els) => gsap.fromTo(els, { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out', stagger: 0.09, clearProps: 'transform,opacity' }),
      })
    }, pageRef)
    return () => ctx.revert()
  }, [])

  useEffect(() => {
    ScrollTrigger.refresh()
    const ready = document.fonts?.ready
    if (ready) ready.then(() => ScrollTrigger.refresh())
  }, [])
    // spotlight cards: tell the card where the cursor is, the glow itself is CSS (.spotlight)
  useEffect(() => {
    const root = pageRef.current
    if (!root || prefersReducedMotion()) return undefined
    const onMove = (e) => {
      const card = e.target.closest?.('.spotlight')
      if (!card) return
      const r = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${e.clientX - r.left}px`)
      card.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    root.addEventListener('pointermove', onMove, { passive: true })
    return () => root.removeEventListener('pointermove', onMove)
  }, [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])


return (
  <div ref={pageRef}>
    <PaperWorld />

    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
    >
      Skip to main content
    </a>

    <header
      className={`fixed inset-x-0 top-0 z-30 flex items-center justify-between border-b px-5 py-3 transition-colors duration-200 sm:px-8 ${
        scrolled
          ? 'border-line/70 bg-bg/85 backdrop-blur-md'
          : 'border-transparent bg-transparent'
      }`}
    >
      <Link to="/" aria-label="ClassOrbit home">
        <Logo size={36} />
      </Link>

      <nav
        className="ml-auto mr-4 hidden items-center gap-6 text-sm text-muted md:flex"
        aria-label="Sections"
      >
        <a href="#board" className="transition hover:text-ink">Features</a>
        <a href="#proof" className="transition hover:text-ink">Try it</a>
        <a href="#roles" className="transition hover:text-ink">Who sees what</a>
      </nav>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={isDark ? 'Switch to paper theme' : 'Switch to slate theme'}
          className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-raised hover:text-ink"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <Link to={appPath}>
          <Button variant="outline" size="sm" icon={CalendarCheck}>
            {appLabel}
          </Button>
        </Link>
      </div>
    </header>

    <div className="relative z-10">
      <main id="main-content">
        <Hero appPath={appPath} appLabel={appLabel} />
        <Marquee />

        <section id="board" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-28">
          <div className="reveal-head">
            <h2 className="mb-3 max-w-2xl text-4xl font-semibold leading-tight">
              Built around how a real department week works
            </h2>

            <p className="mb-10 max-w-xl text-lg text-muted">
              Every block below is a rule the generator follows. Placed on a timetable, because that is where they matter.
            </p>
          </div>

          <FeatureBoard />
        </section>

        <Proof appPath={appPath} />
        <Steps />
        <Roles />
      </main>

      <footer className="border-t border-line px-5 py-10 text-sm text-muted">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <p>
            <b className="text-ink">ClassOrbit</b> · BSE, Bahria University Karachi
          </p>

          <Link to={appPath} className="inline-flex items-center gap-1 text-ink hover:text-accent-text">
            {appLabel} <ArrowRight size={14} />
          </Link>
        </div>
      </footer>
    </div>
  </div>
)
}
