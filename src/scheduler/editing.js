// Helpers for the draft editor (click-to-move).
//
// The editor never decides anything itself. It asks checkUnitAt(), the same
// function the generator uses, so a manual edit can never break a hard rule.

import { buildSessions } from './buildSessions.js'
import { checkUnitAt } from './constraints.js'
import { createState } from './state.js'

/**
 * Rebuild the scheduler's state from a saved timetable (a placement list).
 * @returns {{ state, unitsById }}
 */
export function loadState(input, placements) {
  const { units } = buildSessions(input.offerings)
  const unitsById = new Map(units.map((u) => [u.id, u]))
  const state = createState(input)

  const byUnit = new Map()
  for (const p of placements) {
    if (!byUnit.has(p.unitId)) byUnit.set(p.unitId, [])
    byUnit.get(p.unitId).push(p)
  }
  for (const [unitId, list] of byUnit) {
    const unit = unitsById.get(unitId)
    if (!unit) continue
    const roomBySession = new Map(list.map((p) => [p.sessionId, p.roomId]))
    state.placeUnit(unit, list[0].day, list[0].start, roomBySession, { locked: list[0].locked })
  }
  return { state, unitsById }
}

/**
 * For the selected unit, test every slot. The UI paints ok slots green and the rest red,
 * and shows `reasons[0].message` when the coordinator hovers a red slot.
 * @returns {{day: number, start: number, ok: boolean, reasons: object[]}[]}
 */
export function getMoveTargets(state, unitId) {
  const placed = state.unplaceUnit(unitId) // lift it so it does not block itself
  if (!placed) return []
  const { unit } = placed
  const targets = []
  for (const day of state.days) {
    for (let start = state.firstPeriod; start <= state.lastPeriod; start++) {
      const { ok, reasons } = checkUnitAt(state, unit, day, start)
      targets.push({ day, start, ok, reasons })
    }
  }
  state.placeUnit(unit, placed.day, placed.start, placed.roomBySession, { locked: placed.locked })
  return targets
}

/**
 * Move a placed unit. If the new slot breaks a rule, nothing changes and the reasons come back.
 * @returns {{ok: boolean, reasons: object[]}}
 */
export function moveUnit(state, unitId, day, start) {
  const placed = state.unplaceUnit(unitId)
  if (!placed) return { ok: false, reasons: [{ code: 'NOT_PLACED', message: 'That session is not on the timetable.' }] }
  const result = checkUnitAt(state, placed.unit, day, start)
  if (result.ok) {
    state.placeUnit(placed.unit, day, start, result.roomBySession, { locked: placed.locked })
    return { ok: true, reasons: [] }
  }
  // Put it back exactly where it was.
  state.placeUnit(placed.unit, placed.day, placed.start, placed.roomBySession, { locked: placed.locked })
  return { ok: false, reasons: result.reasons }
}

/** Place a unit that was left unallocated (side panel -> click a slot). */
export function placeUnallocated(state, unit, day, start) {
  const result = checkUnitAt(state, unit, day, start)
  if (!result.ok) return { ok: false, reasons: result.reasons }
  state.placeUnit(unit, day, start, result.roomBySession)
  return { ok: true, reasons: [] }
}

/** Lock or unlock a placed unit so regeneration will not move it. */
export function setLocked(state, unitId, locked) {
  const placed = state.placements.get(unitId)
  if (placed) placed.locked = locked
}

/**
 * Find the next valid (day, start) slot for an already-placed unit, searching
 * forward from its current slot and wrapping around the week.
 * @returns {{ day: number, start: number } | null}
 */
export function findNextValidSlot(state, unitId) {
  const placed = state.unplaceUnit(unitId)
  if (!placed) return null

  const { unit, day: curDay, start: curStart } = placed
  const slots = []
  for (const d of state.days) {
    for (let s = state.firstPeriod; s <= state.lastPeriod; s++) {
      slots.push({ day: d, start: s })
    }
  }

  const curIndex = slots.findIndex((x) => x.day === curDay && x.start === curStart)
  const ordered = curIndex >= 0
    ? [...slots.slice(curIndex + 1), ...slots.slice(0, curIndex)]
    : slots

  let found = null
  for (const candidate of ordered) {
    if (checkUnitAt(state, unit, candidate.day, candidate.start).ok) {
      found = candidate
      break
    }
  }

  state.placeUnit(unit, placed.day, placed.start, placed.roomBySession, { locked: placed.locked })
  return found
}

/**
 * Move a placed unit to the next available valid slot/day.
 * @returns {{ ok: boolean, day?: number, start?: number, reasons: object[] }}
 */
export function shiftUnitToNextSlot(state, unitId) {
  const next = findNextValidSlot(state, unitId)
  if (!next) {
    return {
      ok: false,
      reasons: [{ code: 'NO_OTHER_SLOT', message: 'No other valid slot is available for this session.' }],
    }
  }
  const moved = moveUnit(state, unitId, next.day, next.start)
  return moved.ok ? { ...moved, day: next.day, start: next.start } : moved
}
