// The ONE place where every hard rule is checked.
//
//   checkUnitAt(state, unit, day, start)
//
// asks: "can this unit start at period `start` on `day`?"
// The generator uses it to place classes AND the draft editor uses it to validate manual moves,
// so the two can never disagree.
//
// Hard rules checked here:
//   1. the block fits inside the day
//   2. none of its periods is blocked (e.g. a prayer break)
//   3. the section(s) have no other class at that time
//   4. every teacher is available and not teaching something else (co-teachers included)
//   5. a suitable room exists and is free: right kind (classroom / lab), big enough,
//      and not used by another class

import { REASON, dayName, rangeInclusive } from './constants.js'

/** How many seats a session needs. */
export function neededStrength(state, session) {
  if (session.expectedStrength != null) return session.expectedStrength
  return session.sectionIds.reduce((sum, id) => sum + (state.sectionsById.get(id)?.strength ?? 0), 0)
}

/**
 * @param {import('./state.js').ScheduleState} state
 * @param {object} unit          from buildSessions()
 * @param {number} day           1..5
 * @param {number} start         first period of the block
 * @param {{collectAll?: boolean}} [options]  collectAll = keep checking after the first problem (used for explanations)
 * @returns {{ ok: boolean, reasons: object[], roomBySession: Map|null }}
 */
export function checkUnitAt(state, unit, day, start, { collectAll = false } = {}) {
  const reasons = []
  const seen = new Set() // so the same problem is reported only once
  const add = (code, subjectKind, subjectId, message) => {
    const key = `${code}|${subjectKind}|${subjectId}`
    if (seen.has(key)) return
    seen.add(key)
    reasons.push({ code, subjectKind, subjectId, message })
  }
  const done = () => ({ ok: reasons.length === 0, reasons, roomBySession: null })

  // Rule 1: the block must fit inside the school day
  const end = start + unit.length - 1
  if (!state.days.includes(day) || start < state.firstPeriod || end > state.lastPeriod) {
    add(
      REASON.OUT_OF_RANGE,
      '-',
      null,
      `A ${unit.length}-period block cannot start at period ${start} (the day ends at period ${state.lastPeriod}).`,
    )
    return done()
  }
  const periods = rangeInclusive(start, end)

  // Rule 2: blocked periods
  for (const p of periods) {
    if (state.isBlocked(day, p)) add(REASON.BLOCKED, '-', null, `Period ${p} on ${dayName(day)} is blocked.`)
  }

  // Rule 3: sections. (The owner of a section slot is the unit, so parallel elective groups
  // of the same unit never block each other.)
  for (const sectionId of unit.sectionIds) {
    for (const p of periods) {
      const owner = state.ownerOf('S', sectionId, day, p)
      if (owner !== undefined && owner !== unit.id) {
        add(
          REASON.SECTION_BUSY,
          'S',
          sectionId,
          `${state.labelOf('S', sectionId)} already has a class in period ${p} on ${dayName(day)}.`,
        )
      }
    }
  }

  // Rule 4: teachers (every co-teacher must be free)
  const teacherInThisUnit = new Map() // teacher -> session, to catch one teacher in two parallel groups
  for (const session of unit.sessions) {
    for (const teacherId of session.teacherIds) {
      const other = teacherInThisUnit.get(teacherId)
      if (other !== undefined && other !== session.id) {
        add(
          REASON.TEACHER_BUSY,
          'T',
          teacherId,
          `${state.labelOf('T', teacherId)} is assigned to two parallel groups at once.`,
        )
      }
      teacherInThisUnit.set(teacherId, session.id)

      for (const p of periods) {
        if (!state.isTeacherAvailable(teacherId, day, p)) {
          add(
            REASON.TEACHER_UNAVAILABLE,
            'T',
            teacherId,
            `${state.labelOf('T', teacherId)} is not available in period ${p} on ${dayName(day)}.`,
          )
        }
        const owner = state.ownerOf('T', teacherId, day, p)
        if (owner !== undefined && owner !== session.id) {
          add(
            REASON.TEACHER_BUSY,
            'T',
            teacherId,
            `${state.labelOf('T', teacherId)} is already teaching in period ${p} on ${dayName(day)}.`,
          )
        }
      }
    }
  }

  // Skip the (slower) room search when the slot is already ruled out, unless we need every reason.
  if (reasons.length > 0 && !collectAll) return done()

  // Rule 5: rooms
  const roomBySession = chooseRooms(state, unit, day, periods, add)
  return { ok: reasons.length === 0, reasons, roomBySession: reasons.length === 0 ? roomBySession : null }
}

/**
 * Pick a free, suitable room for every session in the unit (parallel groups get different rooms).
 * Preference: the section's home room first, then the smallest room that is big enough.
 */
function chooseRooms(state, unit, day, periods, add) {
  const roomBySession = new Map()
  const takenByThisUnit = new Set()

  // Sessions with a fixed room go first, then the biggest groups get the first pick of rooms.
  const ordered = [...unit.sessions].sort(
    (a, b) =>
      (b.fixedRoomId != null) - (a.fixedRoomId != null) ||
      neededStrength(state, b) - neededStrength(state, a),
  )

  for (const session of ordered) {
    const needed = neededStrength(state, session)

    // Which rooms could this session use at all?
    let candidates
    if (session.fixedRoomId != null) {
      const room = state.roomsById.get(session.fixedRoomId)
      candidates = room ? [room] : []
    } else {
      candidates = state.rooms.filter((r) => r.kind === session.roomKind)
    }
    if (candidates.length === 0) {
      add(REASON.NO_ROOM_KIND, 'Q', session.id, `${session.courseTitle}: there is no ${session.roomKind} room to use.`)
      continue
    }

    // Big enough?
    const bigEnough = candidates.filter((r) => r.capacity >= needed)
    if (bigEnough.length === 0) {
      add(
        REASON.NO_ROOM_CAPACITY,
        'Q',
        session.id,
        `${session.courseTitle}: no ${session.roomKind} room holds ${needed} students.`,
      )
      continue
    }

    // Free for every period of the block?
    const free = bigEnough.filter(
      (room) =>
        !takenByThisUnit.has(room.id) &&
        periods.every((p) => {
          const owner = state.ownerOf('R', room.id, day, p)
          return owner === undefined || owner === session.id
        }),
    )
    if (free.length === 0) {
      add(
        REASON.NO_ROOM_FREE,
        'Q',
        session.id,
        `${session.courseTitle}: every suitable ${session.roomKind} room is taken on ${dayName(day)}.`,
      )
      continue
    }

    const home = state.sectionsById.get(session.sectionIds[0])?.homeRoomId
    free.sort(
      (a, b) =>
        (a.id === home ? 0 : 1) - (b.id === home ? 0 : 1) ||
        a.capacity - b.capacity ||
        String(a.name).localeCompare(String(b.name)),
    )
    roomBySession.set(session.id, free[0].id)
    takenByThisUnit.add(free[0].id)
  }
  return roomBySession
}
