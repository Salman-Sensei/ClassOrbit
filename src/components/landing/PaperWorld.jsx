// The landing page background: a quiet, fixed, decorative layer behind everything.
//   floor   a faint perspective grid, like the timetable lying on a desk. It fades out after the hero.
//   word    a huge outlined "ORBIT" that slides the opposite way to the scroll
//   grain   fine film grain on top, so the page is not flat
// Neutral on purpose: colour is kept for the timetable blocks. No images, no WebGL. All the looks are CSS in globals.css (.pw-*). This file only feeds it the scroll position.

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
      <div className="pw-floor"><div className="pw-floor-grid" /></div>
      <span className="pw-word">ORBIT</span>
      <div className="pw-grain" />
    </div>
  )
}