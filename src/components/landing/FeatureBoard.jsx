// The features, shown as blocks placed on a small timetable, the way a real week is laid out.
// On wide screens they sit in their cells and drop into place when scrolled into view.
// On narrow screens the same blocks become a simple list.

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { BellRing, DoorOpen, FlaskConical, GitMerge, Layers, MousePointerClick, Printer, ShieldCheck } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { DAY_NAMES } from '../../scheduler/index.js'
import { prefersReducedMotion } from '../../hooks/useLenis.js'

gsap.registerPlugin(ScrollTrigger)

// col = day (1 to 5), row = first period, span = how many periods
const FEATURES = [
  { col: 1, row: 1, span: 3, hue: 176, icon: ShieldCheck, title: 'No clashes, checked twice', text: 'A teacher, a room or a section is never in two places. The generator checks it, and the database refuses a clash even if the app has a bug.' },
  { col: 2, row: 1, span: 3, hue: 38, icon: FlaskConical, title: 'Labs in three periods', text: 'Lab blocks stay together and land in lab rooms. Co-taught labs and sessions without a teacher, like FYP, are supported.' },
  { col: 3, row: 1, span: 2, hue: 286, icon: GitMerge, title: 'Combined classes', text: 'Tick several sections on one offering and they share one slot and one room that fits them all.' },
  { col: 4, row: 1, span: 2, hue: 212, icon: Layers, title: 'Parallel electives', text: 'Elective groups that students choose between run at the same time, as in the printed timetable.' },
  { col: 5, row: 1, span: 3, hue: 342, icon: MousePointerClick, title: 'Click to move', text: 'Click a class and the free slots turn green. Hover a red slot to read why it is blocked.' },
  { col: 3, row: 3, span: 2, hue: 130, icon: DoorOpen, title: 'Rooms that fit', text: 'Capacity, lab or classroom, and fixed rooms are all rules the generator follows.' },
  { col: 4, row: 3, span: 3, hue: 8, icon: BellRing, title: 'Publish and notify', text: 'One click shows the timetable to faculty and students and tells everyone it affects.' },
  { col: 1, row: 4, span: 2, hue: 194, icon: Printer, title: 'Print like the PDF', text: 'Any section, teacher or room prints to a clean A4 page.' },
]

export default function FeatureBoard() {
  const root = useRef(null)

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined
    const ctx = gsap.context(() => {
      ScrollTrigger.batch('.fb-block', {
        start: 'top 88%', once: true,
        onEnter: (els) => gsap.fromTo(els, { y: -36, opacity: 0, rotate: -1.5 }, { y: 0, opacity: 1, rotate: 0, duration: 0.55, ease: 'back.out(1.4)', stagger: 0.07 }),
      })
      gsap.set('.fb-block', { opacity: 0 })
    }, root)
    return () => ctx.revert()
  }, [])

  return (
    <div ref={root}>
      {/* wide: a real board */}
      <div className="fb-board hidden lg:grid" role="list">
        {DAY_NAMES.map((d, i) => <div key={d} className="fb-head" style={{ gridColumn: i + 1, gridRow: 1 }}>{d}</div>)}
        {FEATURES.map((f) => (
          <article key={f.title} role="listitem" className="fb-block" style={{ '--h': f.hue, gridColumn: f.col, gridRow: `${f.row + 1} / span ${f.span}` }}>
            <f.icon size={18} />
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </div>
      {/* narrow: the same blocks as a list */}
      <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {FEATURES.map((f) => (
          <article key={f.title} className="fb-block-flat" style={{ '--h': f.hue }}>
            <f.icon size={18} />
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </div>
    </div>
  )
}
