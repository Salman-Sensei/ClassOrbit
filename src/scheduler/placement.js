// Searching for a place for one unit, plus the limited "backtracking" step.

import { checkUnitAt } from './constraints.js'
import { scoreSpot } from './scoring.js'

/**
 * Try every (day, start period). Keep the valid one with the lowest penalty.
 * @returns {{day, start, roomBySession, score} | null}  null = nowhere to put it
 */
export function findBestSpot(state, unit) {
  let best = null
  const lastStart = state.lastPeriod - unit.length + 1
  for (const day of state.days) {
    for (let start = state.firstPeriod; start <= lastStart; start++) {
      const result = checkUnitAt(state, unit, day, start)
      if (!result.ok) continue
      const score = scoreSpot(state, unit, day, start, result.roomBySession)
      if (best === null || score < best.score) {
        best = { day, start, roomBySession: result.roomBySession, score }
      }
    }
  }
  return best
}

/** Do two units compete for something (a section, a teacher, or the same kind of room)? */
function competes(a, b) {
  if (a.sectionIds.some((s) => b.sectionIds.includes(s))) return true
  const teachersOf = (u) => new Set(u.sessions.flatMap((s) => s.teacherIds))
  const bTeachers = teachersOf(b)
  if ([...teachersOf(a)].some((t) => bTeachers.has(t))) return true
  const roomKindsOf = (u) => new Set(u.sessions.map((s) => s.roomKind))
  const bKinds = roomKindsOf(b)
  return [...roomKindsOf(a)].some((k) => bKinds.has(k))
}

/**
 * BACKTRACKING (bounded). `unit` has nowhere to go. Try this, newest placements first:
 *   1. lift one already-placed unit that competes with it,
 *   2. place `unit` in the freed space,
 *   3. place the lifted unit somewhere else.
 * If step 3 fails, undo everything and try the next candidate.
 * We stop after `maxTries` candidates so the search can never run forever.
 *
 * @param {string[]} placedOrder  ids of generated (not locked) units, oldest first
 * @returns {boolean} true if `unit` is now placed
 */
export function tryBump(state, unit, placedOrder, unitsById, maxTries) {
  let tries = 0
  for (let i = placedOrder.length - 1; i >= 0 && tries < maxTries; i--) {
    const blocker = unitsById.get(placedOrder[i])
    const old = state.placements.get(blocker.id)
    if (!old || old.locked || !competes(unit, blocker)) continue
    tries++

    state.unplaceUnit(blocker.id)
    const spot = findBestSpot(state, unit)
    if (spot) {
      state.placeUnit(unit, spot.day, spot.start, spot.roomBySession)
      const newSpot = findBestSpot(state, blocker)
      if (newSpot) {
        state.placeUnit(blocker, newSpot.day, newSpot.start, newSpot.roomBySession)
        return true
      }
      state.unplaceUnit(unit.id) // blocker has nowhere to go: undo
    }
    state.placeUnit(blocker, old.day, old.start, old.roomBySession) // put the blocker back
  }
  return false
}
