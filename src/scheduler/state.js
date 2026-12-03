// ScheduleState = "who is busy when". It is the scheduler's memory of what is placed.
//
// The whole idea is one Map called `busy`:
//     key   = "T|12|1|3"   ->  kind | id | day | period     (T = teacher, S = section, R = room)
//     value = who owns that slot (a session id, or a unit id for sections)
// To ask "is teacher 12 free on Monday period 3?" we just look the key up.

import { DAYS, PERIODS, rangeInclusive } from './constants.js'

/** rows: [{ teacherId, day, period }] -> Map(teacherId -> Set("day|period")) */
export function buildAvailabilityIndex(rows = []) {
  const index = new Map()
  for (const row of rows) {
    if (!index.has(row.teacherId)) index.set(row.teacherId, new Set())
    index.get(row.teacherId).add(`${row.day}|${row.period}`)
  }
  return index
}

export class ScheduleState {
  /**
   * @param {Object} input
   * @param {Array<{id, name, kind: 'classroom'|'lab', capacity: number}>} input.rooms
   * @param {Array<{id, name, strength: number, homeRoomId?}>} input.sections
   * @param {Array<{id, name}>} [input.teachers]            only used for readable messages
   * @param {Array<{teacherId, day, period}>} [input.availabilityRows]  "teacher IS free then"
   * @param {Array<{day, period}>} [input.blockedSlots]
   */
  constructor({
    rooms,
    sections,
    teachers = [],
    availabilityRows = [],
    blockedSlots = [],
    days = DAYS,
    periods = PERIODS,
  }) {
    this.rooms = rooms
    this.roomsById = new Map(rooms.map((r) => [r.id, r]))
    this.sectionsById = new Map(sections.map((s) => [s.id, s]))
    this.teacherNames = new Map(teachers.map((t) => [t.id, t.name]))
    this.availability = buildAvailabilityIndex(availabilityRows)
    this.blocked = new Set(blockedSlots.map((b) => `${b.day}|${b.period}`))
    this.days = days
    this.periods = periods
    this.firstPeriod = Math.min(...periods)
    this.lastPeriod = Math.max(...periods)

    /** "T|id|day|period" -> owner id */
    this.busy = new Map()
    /** unit id -> { unit, day, start, roomBySession: Map(sessionId -> roomId), locked } */
    this.placements = new Map()
  }

  static key(kind, id, day, period) {
    return `${kind}|${id}|${day}|${period}`
  }

  ownerOf(kind, id, day, period) {
    return this.busy.get(ScheduleState.key(kind, id, day, period))
  }

  isBlocked(day, period) {
    return this.blocked.has(`${day}|${period}`)
  }

  /** A teacher with no availability rows is free all week. */
  isTeacherAvailable(teacherId, day, period) {
    const set = this.availability.get(teacherId)
    return !set || set.has(`${day}|${period}`)
  }

  /** How many periods per week a teacher can teach at all. */
  teacherFreedom(teacherId) {
    const set = this.availability.get(teacherId)
    return set ? set.size : this.days.length * this.periods.length
  }

  /** Sorted list of periods on `day` where this teacher / section / room is busy. */
  occupiedPeriods(kind, id, day) {
    return this.periods.filter((p) => this.busy.has(ScheduleState.key(kind, id, day, p)))
  }

  /** Human-readable name for messages. */
  labelOf(kind, id) {
    if (kind === 'T') return this.teacherNames.get(id) ?? `teacher ${id}`
    if (kind === 'R') return this.roomsById.get(id)?.name ?? `room ${id}`
    if (kind === 'S') return this.sectionsById.get(id)?.name ?? `section ${id}`
    return String(id)
  }

  /** Every busy key this unit would use at (day, start) with the given rooms. */
  #keysFor(unit, day, start, roomBySession) {
    const keys = []
    for (const p of rangeInclusive(start, start + unit.length - 1)) {
      for (const sectionId of unit.sectionIds) {
        keys.push([ScheduleState.key('S', sectionId, day, p), unit.id])
      }
      for (const session of unit.sessions) {
        for (const teacherId of session.teacherIds) {
          keys.push([ScheduleState.key('T', teacherId, day, p), session.id])
        }
        keys.push([ScheduleState.key('R', roomBySession.get(session.id), day, p), session.id])
      }
    }
    return keys
  }

  /** Put a unit on the timetable. Throws if anything it needs is already taken (a scheduler bug). */
  placeUnit(unit, day, start, roomBySession, { locked = false } = {}) {
    const keys = this.#keysFor(unit, day, start, roomBySession)
    for (const [key, owner] of keys) {
      const current = this.busy.get(key)
      if (current !== undefined && current !== owner) {
        throw new Error(`Cannot place ${unit.id}: ${key} is already used by ${current}`)
      }
    }
    for (const [key, owner] of keys) this.busy.set(key, owner)
    this.placements.set(unit.id, { unit, day, start, roomBySession, locked })
  }

  /** Take a unit off the timetable and free everything it used. */
  unplaceUnit(unitId) {
    const placement = this.placements.get(unitId)
    if (!placement) return null
    const { unit, day, start, roomBySession } = placement
    for (const [key] of this.#keysFor(unit, day, start, roomBySession)) this.busy.delete(key)
    this.placements.delete(unitId)
    return placement
  }

  /** The finished timetable as a flat list, one item per session block. */
  toPlacementList() {
    const list = []
    for (const { unit, day, start, roomBySession, locked } of this.placements.values()) {
      for (const session of unit.sessions) {
        const roomId = roomBySession.get(session.id)
        list.push({
          sessionId: session.id,
          unitId: unit.id,
          offeringId: session.offeringId,
          courseTitle: session.courseTitle,
          kind: session.kind,
          groupLabel: session.groupLabel,
          day,
          start,
          length: unit.length,
          roomId,
          roomName: this.labelOf('R', roomId),
          teacherIds: session.teacherIds,
          teacherNames: session.teacherIds.map((t) => this.labelOf('T', t)),
          sectionIds: unit.sectionIds,
          sectionNames: unit.sectionIds.map((s) => this.labelOf('S', s)),
          locked,
        })
      }
    }
    return list.sort((a, b) => a.day - b.day || a.start - b.start || a.sessionId.localeCompare(b.sessionId))
  }
}

/** Build a fresh, empty state from the same input object the generator receives. */
export function createState(input) {
  return new ScheduleState({
    rooms: input.rooms,
    sections: input.sections,
    teachers: input.teachers,
    availabilityRows: input.availabilityRows,
    blockedSlots: input.blockedSlots,
  })
}
