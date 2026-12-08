// The landing page background: a fixed, decorative "paper world" behind everything.
//   tints   three soft colour washes (warm cream, mint, lilac). One fades in per part of the page.
//   blobs   four big colour glows in the course-block colours that drift slowly and move at different
//           speeds while you scroll (parallax)
//   floor   a faint perspective grid, like the timetable lying on a desk. It fades out after the hero.
//   word    a huge outlined "ORBIT" that slides the opposite way to the scroll
//   grain   fine film grain on top, so the page stops looking flat
// No images, no WebGL. All the looks are CSS in globals.css (.pw-*). This file only feeds it the scroll position.

import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../hooks/useLenis.js'

const clamp = (n) => Math.min(1, Math.max(0, n))

export default function PaperWorld() {
  const ref = useRef(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    let raf = 0

    const paint = () => {
      raf = 0
      const vh = window.innerHeight
      const max = Math.max(1, document.documentElement.scrollHeight - vh)
      const y = window.scrollY
      const page = clamp(y / max) // 0 at the top of the page, 1 at the bottom
      const hero = clamp(y / (vh * 3.2)) // 0 to 1 while the hero scene plays
      const s = el.style
      s.setProperty('--sy', page.toFixed(4))
      s.setProperty('--hero', hero.toFixed(4))
      s.setProperty('--t1', clamp(1 - page * 2.2).toFixed(3)) // warm cream: the top
      s.setProperty('--t2', clamp(1 - Math.abs(page - 0.5) / 0.35).toFixed(3)) // mint: the middle
      s.setProperty('--t3', clamp((page - 0.55) * 2.5).toFixed(3)) // lilac: the end
    }
    const schedule = () => { if (!raf) raf = requestAnimationFrame(paint) }

    paint()
    window.addEventListener('resize', schedule)
    if (!prefersReducedMotion()) window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <div ref={ref} className="pw" aria-hidden="true">
      <div className="pw-tint pw-tint-1" />
      <div className="pw-tint pw-tint-2" />
      <div className="pw-tint pw-tint-3" />
      <span className="pw-blob pw-blob-mint" />
      <span className="pw-blob pw-blob-peach" />
      <span className="pw-blob pw-blob-pink" />
      <span className="pw-blob pw-blob-sky" />
      <div className="pw-floor"><div className="pw-floor-grid" /></div>
      <span className="pw-word">ORBIT</span>
      <div className="pw-grain" />
    </div>
  )
}