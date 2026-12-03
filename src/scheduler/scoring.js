// Soft goals. Every valid slot gets a PENALTY score; the generator picks the lowest.
// (Hard rules live in constraints.js. Nothing here can make a clash.)
//
// Penalties, from most to least important:
//   * leaving gaps in a section's day
//   * putting the same course twice on one day for a section
//   * leaving gaps in a teacher's day
//   * piling more classes on an already-busy day (balances the week)
//   * not using the section's home room
//   * a tiny nudge toward earlier periods (makes results predictable)

import { rangeInclusive } from './constants.js'

export const WEIGHTS = {
  sectionGap: 10,
  sameCourseSameDay: 15,
  teacherGap: 4,
  dayLoad: 2,
  notHomeRoom: 3,
  lateStart: 0.1,
}

/** Empty periods between the first and last class of a day. [1,2,5] has 2 gaps. */
export function countGaps(sortedPeriods) {
  if (sortedPeriods.length === 0) return 0
  const first = sortedPeriods[0]
  const last = sortedPeriods[sortedPeriods.length - 1]
  return last - first + 1 - sortedPeriods.length
}

function withBlock(existing, start, length) {
  return [...new Set([...existing, ...rangeInclusive(start, start + length - 1)])].sort((a, b) => a - b)
}

/** Does this section already have the same course on this day? */
function sectionHasCourseOnDay(state, unit, sectionId, day) {
  const courseKey = unit.sessions[0].courseKey
  for (const placed of state.placements.values()) {
    if (placed.day !== day || placed.unit.id === unit.id) continue
    if (!placed.unit.sectionIds.includes(sectionId)) continue
    if (placed.unit.sessions.some((s) => s.courseKey === courseKey)) return true
  }
  return false
}

/**
 * Lower is better.
 * @returns {number}
 */
export function scoreSpot(state, unit, day, start, roomBySession) {
  let penalty = 0

  for (const sectionId of unit.sectionIds) {
    const existing = state.occupiedPeriods('S', sectionId, day)
    const after = withBlock(existing, start, unit.length)
    penalty += WEIGHTS.sectionGap * (countGaps(after) - countGaps(existing))
    penalty += WEIGHTS.dayLoad * existing.length
    if (sectionHasCourseOnDay(state, unit, sectionId, day)) penalty += WEIGHTS.sameCourseSameDay
  }

  for (const session of unit.sessions) {
    for (const teacherId of session.teacherIds) {
      const existing = state.occupiedPeriods('T', teacherId, day)
      const after = withBlock(existing, start, unit.length)
      penalty += WEIGHTS.teacherGap * (countGaps(after) - countGaps(existing))
    }
    const home = state.sectionsById.get(session.sectionIds[0])?.homeRoomId
    if (session.roomKind === 'classroom' && home != null && roomBySession.get(session.id) !== home) {
      penalty += WEIGHTS.notHomeRoom
    }
  }

  return penalty + WEIGHTS.lateStart * start
}
