// The features, shown as blocks placed on a small timetable, the way a real week is laid out.
// On wide screens they sit in their cells and drop into place when scrolled into view.
// Clicking "Click to move" previews green move targets and blocked slots right on the board.
// On narrow screens the same blocks become a simple list.

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { BellRing, DoorOpen, FlaskConical, GitMerge, Layers, MousePointerClick, Printer, RotateCcw, ShieldCheck } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { DAY_NAMES } from '../../scheduler/index.js'
import { prefersReducedMotion } from '../../hooks/useLenis.js'

gsap.registerPlugin(ScrollTrigger)

const PERIOD_ROWS = [1, 2, 3, 4, 5]
const DEFAULT_MOVE_POS = { col: 5, row: 1 }
const MOVE_SLOTS = [
  { col: 5, row: 1, label: 'Fri P1–P2' },
  { col: 5, row: 3, label: 'Fri P3–P4' },
  { col: 2, row: 4, label: 'Tue P4–P5' },
]

// col = day (1 to 5), row = first period, span = how many periods
const FEATURES = [
  { id: 'clashes', col: 1, row: 1, span: 3, hue: 176, icon: ShieldCheck, title: 'No clashes, checked twice', text: 'Checked by the generator and again by the database.' },
  { id: 'labs', col: 2, row: 1, span: 3, hue: 38, icon: FlaskConical, title: 'Labs in three periods', text: 'Three periods in a row, in lab rooms.' },
  { id: 'combined', col: 3, row: 1, span: 2, hue: 286, icon: GitMerge, title: 'Combined classes', text: 'Several sections, one slot, one room.' },
  { id: 'electives', col: 4, row: 1, span: 2, hue: 212, icon: Layers, title: 'Parallel electives', text: 'Groups run at the same time.' },
  { id: 'move', col: 5, row: 1, span: 2, hue: 342, icon: MousePointerClick, title: 'Click to move', text: 'Green slots are free. Hover red to see why not.', movable: true },
  { id: 'rooms', col: 3, row: 3, span: 2, hue: 130, icon: DoorOpen, title: 'Rooms that fit', text: 'Capacity and room type are respected.' },
  { id: 'publish', col: 4, row: 3, span: 3, hue: 8, icon: BellRing, title: 'Publish and notify', text: 'Faculty and students are notified.' },
  { id: 'print', col: 1, row: 4, span: 2, hue: 194, icon: Printer, title: 'Print like the PDF', text: 'Any view exports to PDF.' },
]

export default function FeatureBoard() {
  const root = useRef(null)
  const [moving, setMoving] = useState(false)
  const [movePos, setMovePos] = useState(DEFAULT_MOVE_POS)

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return undefined
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia()
      mm.add('(min-width: 1024px)', () => {
        gsap.set('.fb-block', { opacity: 0, y: 20 })
        ScrollTrigger.batch('.fb-block', {
          start: 'top 88%',
          once: true,
          onEnter: (els) => gsap.to(els, { y: 0, opacity: 1, duration: 0.65, ease: 'power3.out', stagger: 0.055, clearProps: 'transform,opacity' }),
        })
      })
      mm.add('(max-width: 1023px)', () => {
        gsap.set('.fb-block-flat', { opacity: 0, y: 16 })
        ScrollTrigger.batch('.fb-block-flat', {
          start: 'top 90%',
          once: true,
          onEnter: (els) => gsap.to(els, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out', stagger: 0.055, clearProps: 'transform,opacity' }),
        })
      })
    }, root)
    return () => ctx.revert()
  }, [])

  const isMoved = movePos.col !== DEFAULT_MOVE_POS.col || movePos.row !== DEFAULT_MOVE_POS.row
  const availableTargets = MOVE_SLOTS.filter((s) => !(s.col === movePos.col && s.row === movePos.row))

  const cellBlockedReason = (col, row) => {
    if (!moving) return undefined
    if (col === 5 && row === 5) return 'Blocked: Friday prayer break'
    if (col === 3 && row === 5) return 'Needs 2 consecutive periods'
    const isTargetCell = availableTargets.some((t) => t.col === col && (row === t.row || row === t.row + 1))
    if (!isTargetCell) return 'Slot already occupied'
    return undefined
  }

  return (
    <div ref={root}>
      {isMoved && (
        <div className="mb-3 hidden justify-end lg:flex">
          <button
            type="button"
            onClick={() => { setMovePos(DEFAULT_MOVE_POS); setMoving(false) }}
            className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
          >
            <RotateCcw size={12} /> Reset board
          </button>
        </div>
      )}

      {/* wide: a real weekly board */}
      <div className="fb-board hidden lg:grid" role="region" aria-label="Timetable of ClassOrbit features">
        <div className="fb-head fb-head-corner" style={{ gridColumn: 1, gridRow: 1 }} aria-hidden="true" />
        {DAY_NAMES.map((d, i) => (
          <div key={d} className="fb-head" style={{ gridColumn: i + 2, gridRow: 1 }}>{d}</div>
        ))}

        {PERIOD_ROWS.map((p) => (
          <div key={p} className="fb-time" style={{ gridColumn: 1, gridRow: p + 1 }}>P{p}</div>
        ))}

        {DAY_NAMES.flatMap((_, d) =>
          PERIOD_ROWS.map((p) => {
            const col = d + 1
            const blocked = cellBlockedReason(col, p)
            return (
              <div
                key={`${col}-${p}`}
                className="fb-cell"
                style={{ gridColumn: col + 1, gridRow: p + 1 }}
                data-target={blocked ? 'no' : undefined}
                title={blocked}
              />
            )
          }),
        )}

        {moving && availableTargets.map((target) => (
          <button
            key={target.label}
            type="button"
            className="fb-target-slot"
            style={{ gridColumn: target.col + 1, gridRow: `${target.row + 1} / span 2` }}
            onClick={() => { setMovePos({ col: target.col, row: target.row }); setMoving(false) }}
          >
            Move here
          </button>
        ))}

        {FEATURES.map((f) => {
          const col = f.movable ? movePos.col : f.col
          const row = f.movable ? movePos.row : f.row
          const Tag = f.movable ? 'button' : 'article'
          return (
            <Tag
              key={f.id}
              type={f.movable ? 'button' : undefined}
              onClick={f.movable ? () => setMoving((v) => !v) : undefined}
              aria-pressed={f.movable ? moving : undefined}
              data-interactive={f.movable ? 'true' : undefined}
              data-selected={f.movable && moving ? 'true' : undefined}
              data-dim={moving && !f.movable ? 'true' : undefined}
              className="fb-block"
              style={{ '--h': f.hue, gridColumn: col + 1, gridRow: `${row + 1} / span ${f.span}` }}
            >
              <f.icon size={18} />
              {f.movable ? (
                <>
                  <span className="fb-title">{f.title}</span>
                  <span className="fb-desc">{f.text}</span>
                </>
              ) : (
                <>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </>
              )}
            </Tag>
          )
        })}
      </div>

      {/* narrow: the same blocks as a list */}
      <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {FEATURES.map((f) => (
          <article key={f.id} className="fb-block-flat" style={{ '--h': f.hue }}>
            <f.icon size={18} />
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </div>
    </div>
  )
}
