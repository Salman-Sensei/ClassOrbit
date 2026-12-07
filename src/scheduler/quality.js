// scoreTimetable(): grades a finished timetable (a placement list) on the soft goals.
// Pure JavaScript, no React. The Editor shows it live and the Clash report shows it too.
//
// Score = 100 minus penalties (never below 0). It is a guide for comparing versions,
// not a hard rule: hard rules are enforced by constraints.js and audit.js.

import { countGaps } from './scoring.js'

export const QUALITY_WEIGHTS = {
  sectionGap: 3, // each empty period inside a section's day
  teacherGap: 1, // each empty period inside a teacher's day
  lateEnd: 1, // each section-day that ends in period `lateFrom` or later
  longRun: 1, // each period beyond `maxRun` in a row for a teacher
}

/** One entry per (owner, day): { id, day, periods: sorted busy periods }. The id keeps its original type. */
function periodsByOwner(placements, idsOf) {
  const map = new Map()
  for (const p of placements) {
    for (const id of idsOf(p)) {
      const key = `${id}|${p.day}`
      if (!map.has(key)) map.set(key, { id, day: p.day, set: new Set() })
      for (let i = 0; i < p.length; i++) map.get(key).set.add(p.start + i)
    }
  }
  return [...map.values()].map(({ id, day, set }) => ({ id, day, periods: [...set].sort((a, b) => a - b) }))
}

/** Longest run of back-to-back periods in a sorted list. [1,2,3,5] -> 3 */
export function longestRun(sorted) {
  let best = 0
  let run = 0
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1
    best = Math.max(best, run)
  }
  return best
}

/**
 * @param {object[]} placements
 * @param {{lateFrom?: number, maxRun?: number}} [options]
 */
export function scoreTimetable(placements, { lateFrom = 8, maxRun = 4 } = {}) {
  const sections = periodsByOwner(placements, (p) => p.sectionIds)
  const teachers = periodsByOwner(placements, (p) => p.teacherIds)

  let sectionGaps = 0
  let lateEnds = 0
  for (const { periods } of sections) {
    sectionGaps += countGaps(periods)
    if (periods[periods.length - 1] >= lateFrom) lateEnds++
  }

  let teacherGaps = 0
  let overRun = 0
  const busiestDay = { teacherId: null, day: null, periods: 0 }
  const longest = { teacherId: null, day: null, length: 0 }
  for (const { id: teacherId, day, periods } of teachers) {
    teacherGaps += countGaps(periods)
    if (periods.length > busiestDay.periods) Object.assign(busiestDay, { teacherId, day, periods: periods.length })
    const run = longestRun(periods)
    if (run > longest.length) Object.assign(longest, { teacherId, day, length: run })
    if (run > maxRun) overRun += run - maxRun
  }

  const w = QUALITY_WEIGHTS
  const penalty = w.sectionGap * sectionGaps + w.teacherGap * teacherGaps + w.lateEnd * lateEnds + w.longRun * overRun
  return {
    score: Math.max(0, Math.round(100 - penalty)),
    sectionGaps,
    teacherGaps,
    lateEnds,
    overRun,
    busiestDay, // the teacher with the most periods on one day
    longest, // the teacher with the longest back-to-back run
  }
}