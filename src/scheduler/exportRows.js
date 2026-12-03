// Converts the scheduler's result into the "one row per occupied period" shape
// that the database stores (see supabase/migrations/..._schema.sql).

import { rangeInclusive } from './constants.js'

/**
 * @param {object[]} placements  from generateTimetable()
 * @returns {object[]}  one item per session per period
 */
export function expandToPeriodRows(placements) {
  const rows = []
  for (const p of placements) {
    for (const period of rangeInclusive(p.start, p.start + p.length - 1)) {
      rows.push({
        sessionKey: p.sessionId,
        unitKey: p.unitId,
        offeringId: p.offeringId,
        day: p.day,
        period,
        roomId: p.roomId,
        blockStart: p.start,
        blockLength: p.length,
        isLocked: Boolean(p.locked),
        teacherIds: p.teacherIds,
        sectionIds: p.sectionIds,
      })
    }
  }
  return rows
}
