// generateTimetable(): the main entry point. Read this file first.
//
// The algorithm in plain words:
//   1. Turn offerings into units (buildSessions.js).
//   2. Put locked units where they are (the coordinator pinned them).
//   3. Sort the rest: elective groups, combined classes, labs, then lectures;
//      inside each group, the hardest first (long blocks, many sections, busy teachers).
//   4. For each unit, find the valid slot with the lowest penalty (placement.js).
//   5. If there is none, try a bounded backtrack: move one earlier unit out of the way.
//   6. Still nothing? Add it to the "unplaced" list with the reasons (explain.js).

import { buildSessions } from './buildSessions.js'
import { DEFAULT_LAB_LENGTH } from './constants.js'
import { checkUnitAt } from './constraints.js'
import { explainFailure } from './explain.js'
import { findBestSpot, tryBump } from './placement.js'
import { createState } from './state.js'

/**
 * Order units so the hardest are placed first.
 * "Pressure" = how much a teacher has to teach compared with how many periods they have free.
 */
function orderUnits(units, state) {
  const periodsByTeacher = new Map()
  for (const unit of units) {
    for (const session of unit.sessions) {
      for (const t of session.teacherIds) periodsByTeacher.set(t, (periodsByTeacher.get(t) ?? 0) + unit.length)
    }
  }
  const pressure = (unit) =>
    Math.max(
      0,
      ...unit.sessions.flatMap((s) => s.teacherIds.map((t) => periodsByTeacher.get(t) / state.teacherFreedom(t))),
    )
  const difficulty = (unit) =>
    unit.length * 10 + unit.sectionIds.length * 5 + unit.sessions.length * 5 + pressure(unit) * 100

  return [...units].sort(
    (a, b) => a.tier - b.tier || difficulty(b) - difficulty(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
}

/**
 * @param {Object} input
 * @param {import('./buildSessions.js').Offering[]} input.offerings
 * @param {Array} input.rooms
 * @param {Array} input.sections
 * @param {Array} [input.teachers]
 * @param {Array} [input.availabilityRows]
 * @param {Array} [input.blockedSlots]
 * @param {Array<{unitId: string, day: number, start: number, roomBySession?: Object}>} [input.lockedPlacements]
 * @param {Object} [options]
 * @param {number} [options.maxBumpTries=30]  how hard to backtrack before giving up
 * @param {number} [options.labLength=3]
 * @returns {{ placements: object[], unplaced: object[], stats: object }}
 */
export function generateTimetable(input, options = {}) {
  const started = Date.now()
  const { maxBumpTries = 30, labLength = DEFAULT_LAB_LENGTH } = options

  const { units } = buildSessions(input.offerings, { labLength })
  const unitsById = new Map(units.map((u) => [u.id, u]))
  const state = createState(input)
  const unplaced = []

  const report = (unit, summary, details = []) => ({
    unitId: unit.id,
    title: unit.title,
    sectionNames: unit.sectionIds.map((s) => state.labelOf('S', s)),
    length: unit.length,
    reason: summary,
    details,
  })

  // Step 2: locked placements stay exactly where the coordinator put them.
  const lockedIds = new Set()
  for (const lock of input.lockedPlacements ?? []) {
    const unit = unitsById.get(lock.unitId)
    if (!unit) continue
    lockedIds.add(unit.id)
    const check = checkUnitAt(state, unit, lock.day, lock.start)
    if (!check.ok) {
      unplaced.push(report(unit, `Locked session is no longer valid: ${check.reasons[0].message}`))
      continue
    }
    const rooms = lock.roomBySession ? new Map(Object.entries(lock.roomBySession)) : check.roomBySession
    state.placeUnit(unit, lock.day, lock.start, rooms, { locked: true })
  }

  // Steps 3-6
  const todo = orderUnits(
    units.filter((u) => !lockedIds.has(u.id)),
    state,
  )
  const placedOrder = []
  let bumps = 0

  for (const unit of todo) {
    const spot = findBestSpot(state, unit)
    if (spot) {
      state.placeUnit(unit, spot.day, spot.start, spot.roomBySession)
      placedOrder.push(unit.id)
    } else if (tryBump(state, unit, placedOrder, unitsById, maxBumpTries)) {
      placedOrder.push(unit.id)
      bumps++
    } else {
      const why = explainFailure(state, unit)
      unplaced.push(report(unit, why.summary, why.details))
    }
  }

  return {
    placements: state.toPlacementList(),
    unplaced,
    stats: {
      totalUnits: units.length,
      placedUnits: state.placements.size,
      unplacedUnits: unplaced.length,
      bumps,
      ms: Date.now() - started,
    },
  }
}
