// findClashes(): an independent double-check of a finished timetable.
//
// It does not trust the scheduler. It simply walks every placement and records who uses
// each (teacher | section | room, day, period). If two different owners meet in one slot,
// that is a clash. Used by the Clash report page and by the tests.

import { rangeInclusive } from './constants.js'

/**
 * @param {object[]} placements  from generateTimetable() or loaded from the database
 * @returns {{kind: 'teacher'|'section'|'room', id, day: number, period: number, a: string, b: string}[]}
 */
export function findClashes(placements) {
  const used = new Map() // "T|id|day|period" -> owner
  const clashes = []
  const kindName = { T: 'teacher', S: 'section', R: 'room' }

  const claim = (kind, id, day, period, owner) => {
    const key = `${kind}|${id}|${day}|${period}`
    const current = used.get(key)
    if (current !== undefined && current !== owner) {
      clashes.push({ kind: kindName[kind], id, day, period, a: current, b: owner })
    } else {
      used.set(key, owner)
    }
  }

  for (const p of placements) {
    for (const period of rangeInclusive(p.start, p.start + p.length - 1)) {
      claim('R', p.roomId, p.day, period, p.sessionId)
      for (const teacherId of p.teacherIds) claim('T', teacherId, p.day, period, p.sessionId)
      // Sections are owned by the UNIT, so parallel elective groups do not count as a clash.
      for (const sectionId of p.sectionIds) claim('S', sectionId, p.day, period, p.unitId)
    }
  }
  return clashes
}
