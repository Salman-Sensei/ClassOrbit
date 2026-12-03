// Landing page. One idea: a timetable assembling itself while you scroll.
//   hero   - 3D blocks fly into a 5 x 9 week (three.js), headline changes in three steps (GSAP ScrollTrigger)
//   board  - the features as blocks on a mini timetable
//   proof  - runs the real scheduler on the real BSE Fall 2026 data, in your browser
//   steps  - the four things the advisor does
// Smooth scrolling comes from Lenis.

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight, CalendarCheck, ChevronDown, Cog, GraduationCap, ShieldCheck, MousePointerClick, Moon, Play, Send, Sun, Table2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { buildRawDataset } from '../api/seedDataset.js'
import { buildSchedulerInput } from '../api/mapInput.js'
import Logo from '../components/Logo.jsx'
import FeatureBoard from '../components/landing/FeatureBoard.jsx'
import { Button } from '../components/ui.jsx'
import { useTheme } from '../context/ThemeContext.jsx'
import { prefersReducedMotion, useLenis } from '../hooks/useLenis.js'
import { findClashes, generateTimetable } from '../scheduler/index.js'

gsap.registerPlugin(ScrollTrigger)
const HeroScene = lazy(() => import('../components/landing/HeroScene.jsx'))

const webglOk = () => { try { return Boolean(document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl')) } catch { return false } }

function Hero() {
  const { isDark } = useTheme()
  const wrap = useRef(null)
  const progress = useRef(prefersReducedMotion() ? 1 : 0)
  const lines = useRef([])
  const hint = useRef(null)
  const [active, setActive] = useState(true)
  const [gl] = useState(webglOk)

  useLayoutEffect(() => {
    const show = (el, v) => { if (el) { el.style.opacity = v; el.style.transform = `translateY(${(1 - v) * 24}px)` } }
    // headline stages: [fade in from, fully in, start fading out, gone]
    const stages = [[-1, -0.5, 0.14, 0.24], [0.3, 0.4, 0.6, 0.68], [0.74, 0.84, 2, 3]]
    const apply = (p) => {
      stages.forEach(([a, b, c, d], i) => {
        const v = p < b ? Math.max(0, (p - a) / (b - a)) : p > c ? Math.max(0, 1 - (p - c) / (d - c)) : 1
        show(lines.current[i], v)
        if (lines.current[i]) lines.current[i].style.pointerEvents = v > 0.6 ? 'auto' : 'none'
      })
      if (hint.current) hint.current.style.opacity = Math.max(0, 1 - p * 12)
    }
    if (prefersReducedMotion()) { apply(0.95); progress.current = 1; return undefined }
    apply(0)
    const trigger = ScrollTrigger.create({
      trigger: wrap.current, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (self) => { progress.current = self.progress; apply(self.progress) },
      onToggle: (self) => setActive(self.isActive || self.progress > 0),
    })
    return () => trigger.kill()
  }, [])

  return (
    <section ref={wrap} style={{ height: prefersReducedMotion() ? '100svh' : '420svh' }} aria-label="Introduction">
      <div className="hero-stage">
        {gl && <div className="absolute inset-0"><Suspense fallback={null}><HeroScene progress={progress} dark={isDark} active={active} /></Suspense></div>}
        <div className="hero-copy">
          <div className="relative h-56 w-full sm:h-64 md:h-72">
            <div ref={(el) => (lines.current[0] = el)} className="hero-line">
              <h1 className="text-[clamp(2.3rem,5vw,4.2rem)] font-semibold leading-[0.98]">Hundreds of classes. Five days. Nine periods.</h1>
              <p className="mt-4 max-w-md text-lg text-muted">The BSE department builds this puzzle twice a year, by hand. Scroll and watch it solve.</p>
            </div>
            <div ref={(el) => (lines.current[1] = el)} className="hero-line">
              <h2 className="text-[clamp(2rem,4.6vw,3.6rem)] font-semibold leading-[1.02]">No teacher, room or section is ever in two places at once.</h2>
              <p className="mt-4 max-w-md text-lg text-muted">Labs stay in three-period blocks. Combined classes and parallel electives share their slots.</p>
            </div>
            <div ref={(el) => (lines.current[2] = el)} className="hero-line">
              <h2 className="text-[clamp(2rem,4.6vw,3.6rem)] font-semibold leading-[1.02]">The advisor reviews it, moves a class with a click, and publishes.</h2>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/login"><Button icon={Play}>Try the demo</Button></Link>
                <a href="#board"><Button variant="outline">See what it does</Button></a>
              </div>
            </div>
          </div>
        </div>
        <div ref={hint} className="absolute bottom-5 left-1/2 hidden -translate-x-1/2 items-center gap-1 text-sm text-muted md:flex"><ChevronDown size={16} className="animate-bounce" /> Scroll</div>
      </div>
    </section>
  )
}

/** Runs the real scheduler on the real Fall 2026 data, right here. */
function Proof() {
  const [out, setOut] = useState(null)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    await new Promise((r) => setTimeout(r, 50))
    const raw = buildRawDataset()
    const input = buildSchedulerInput(raw, 1)
    const result = generateTimetable(input)
    setOut({
      offerings: input.offerings.length, teachers: raw.teachers.length, rooms: raw.rooms.length, sections: input.sections.length,
      placed: result.stats.placedUnits, total: result.stats.totalUnits, ms: result.stats.ms, clashes: findClashes(result.placements).length,
    })
    setBusy(false)
  }
  const cells = out ? [
    [out.offerings, 'offerings'], [out.teachers, 'teachers'], [out.rooms, 'rooms and labs'], [out.sections, 'sections'],
    [`${out.placed} / ${out.total}`, 'units placed'], [`${out.ms} ms`, 'to generate'], [out.clashes, out.clashes === 1 ? 'clash found' : 'clashes found'],
  ] : []
  return (
    <section id="proof" className="mx-auto max-w-6xl px-5 py-24">
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="text-4xl font-semibold leading-tight">Do not take our word for it. Run it.</h2>
          <p className="mt-4 max-w-md text-lg text-muted">This button loads the real BSE Fall 2026 offerings from the department PDF and runs the same scheduler the app uses, here in your browser, with a separate clash check afterwards.</p>
          <Button className="mt-6" icon={Cog} loading={busy} onClick={run}>{out ? 'Run it again' : 'Generate Fall 2026'}</Button>
        </div>
        <div className="grid min-h-48 grid-cols-2 gap-3 sm:grid-cols-3" aria-live="polite">
          {out ? cells.map(([v, label], i) => (
            <div key={label} className="rounded-xl border border-line bg-surface p-4" style={{ animation: `pop .4s ${i * 0.05}s both` }}>
              <div className="font-display text-3xl font-semibold">{v}</div><div className="text-sm text-muted">{label}</div>
            </div>
          )) : <div className="col-span-full grid place-items-center rounded-xl border border-dashed border-line-strong p-8 text-muted">The numbers appear here.</div>}
        </div>
      </div>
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
    <section className="mx-auto max-w-6xl px-5 pb-24">
      <h2 className="mb-10 text-4xl font-semibold">The advisor does four things</h2>
      <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="bg-surface p-6">
            <s.icon size={22} className="text-accent" />
            <h3 className="mt-4 text-xl font-semibold">{s.title}</h3>
            <p className="mt-2 text-sm text-muted">{s.text}</p>
            <span className="mt-4 block text-sm text-faint">Step {i + 1}</span>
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
    <section id="roles" className="mx-auto max-w-6xl px-5 pb-24">
      <h2 className="mb-3 text-4xl font-semibold">One timetable, three views</h2>
      <p className="mb-10 max-w-xl text-lg text-muted">Access is decided by the database, not by hiding buttons.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {ROLES.map((r) => (
          <div key={r.who} className="rounded-2xl border border-line bg-surface p-6">
            <r.icon size={22} className="text-lagoon" />
            <h3 className="mt-4 text-xl font-semibold">{r.who}</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted">{r.points.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function Landing() {
  useLenis()
  const { isDark, toggle } = useTheme()
  useEffect(() => { ScrollTrigger.refresh() }, [])

  return (
    <div>
      <style>{'@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}'}</style>
      <header className="fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-3 sm:px-8">
        <Link to="/" aria-label="ClassOrbit home"><Logo size={36} /></Link>
        <nav className="ml-auto mr-4 hidden items-center gap-6 text-sm text-muted md:flex" aria-label="Sections">
          <a href="#board" className="hover:text-ink">Features</a>
          <a href="#proof" className="hover:text-ink">Try it</a>
          <a href="#roles" className="hover:text-ink">Who sees what</a>
        </nav>
        <div className="flex items-center gap-2">
          <button onClick={toggle} aria-label={isDark ? 'Switch to paper theme' : 'Switch to slate theme'} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">{isDark ? <Sun size={18} /> : <Moon size={18} />}</button>
          <Link to="/login"><Button variant="outline" size="sm" icon={CalendarCheck}>Open the app</Button></Link>
        </div>
      </header>

      <main>
        <Hero />
        <section id="board" className="mx-auto max-w-6xl px-5 py-24">
          <h2 className="mb-3 max-w-2xl text-4xl font-semibold leading-tight">Built around how a real department week works</h2>
          <p className="mb-10 max-w-xl text-lg text-muted">Every block below is a rule the generator follows. Placed on a timetable, because that is where they matter.</p>
          <FeatureBoard />
        </section>
        <Proof />
        <Steps />
        <Roles />
      </main>

      <footer className="border-t border-line px-5 py-10 text-sm text-muted">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <p><b className="text-ink">ClassOrbit</b> · Automatic Timetable Generator · BSE, Bahria University Karachi · Software Construction CEP (SEN-311)</p>
          <Link to="/login" className="inline-flex items-center gap-1 text-ink hover:text-accent-text">Open the app <ArrowRight size={14} /></Link>
        </div>
      </footer>
    </div>
  )
}
