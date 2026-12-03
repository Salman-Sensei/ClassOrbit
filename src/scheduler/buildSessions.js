// Step 1 of scheduling: turn "offerings" (what the department teaches)
// into "sessions" (blocks that must be placed on the timetable) and "units".
//
// Words used throughout the scheduler:
//   offering : course X for section(s) Y with teacher(s) Z, N periods per week
//   session  : ONE block of consecutive periods of an offering (e.g. a 2-period lecture)
//   unit     : the thing we actually place. Usually one session. For elective groups it is
//              ALL the parallel groups of one elective block (they must share the same time).
//
// Offering shape (JSDoc):
// @typedef {Object} Offering
// @property {string|number} id
// @property {string|number} [courseId]
// @property {string} courseTitle
// @property {'theory'|'lab'} kind
// @property {Array<string|number>} sectionIds      several ids = combined class
// @property {Array<string|number>} teacherIds      several = co-taught, none = no teacher (FYP)
// @property {number} [periodsPerWeek]              labs default to the lab length (3)
// @property {number[]} [blockSizes]                e.g. [3, 3]; default is splitIntoBlocks()
// @property {'classroom'|'lab'} [roomKind]         default: 'lab' for labs, else 'classroom'
// @property {string|number} [fixedRoomId]          e.g. the Applied Physics Lab
// @property {string|number} [electiveBlockId]      offerings sharing this run in parallel
// @property {string} [groupLabel]                  'Group 1'
// @property {number} [expectedStrength]            overrides section strength for the room check

import { DEFAULT_LAB_LENGTH } from './constants.js'

/**
 * Split weekly periods into blocks of consecutive periods.
 * 3 periods become a 2-period block plus a 1-period block, as in the real timetables.
 */
export function splitIntoBlocks(periodsPerWeek) {
  const table = { 1: [1], 2: [2], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3] }
  if (table[periodsPerWeek]) return [...table[periodsPerWeek]]
  // More than 6 periods: take 3 at a time.
  const blocks = []
  let left = periodsPerWeek
  while (left > 0) {
    const size = Math.min(3, left)
    blocks.push(size)
    left -= size
  }
  return blocks
}

/** The block sizes of one offering, with a clear error if the numbers do not add up. */
export function blockSizesFor(offering, labLength = DEFAULT_LAB_LENGTH) {
  const isLab = offering.kind === 'lab'
  const declared = offering.periodsPerWeek // what the coordinator typed, if anything
  if (offering.blockSizes) {
    const sum = offering.blockSizes.reduce((a, b) => a + b, 0)
    if (declared !== undefined && sum !== declared) {
      throw new Error(
        `Offering ${offering.id} (${offering.courseTitle}): blockSizes add up to ${sum} but periodsPerWeek is ${declared}`,
      )
    }
    return [...offering.blockSizes]
  }
  const periods = declared ?? (isLab ? labLength : undefined)
  if (periods === undefined) {
    throw new Error(`Offering ${offering.id} (${offering.courseTitle}) needs periodsPerWeek or blockSizes`)
  }
  // A lab is never split: it stays in one run of consecutive periods.
  return isLab ? [periods] : splitIntoBlocks(periods)
}

/** Tier decides placement order: harder, more constrained things go first. */
function tierOf(sessions, sectionIds) {
  if (sessions.some((s) => s.electiveBlockId != null)) return 0 // elective groups
  if (sectionIds.length > 1) return 1 // combined classes
  if (sessions[0].kind === 'lab') return 2 // labs (long, need lab rooms)
  return 3 // ordinary lectures
}

/**
 * Expand offerings into sessions and group them into units.
 * @param {Offering[]} offerings
 * @returns {{ sessions: object[], units: object[] }}
 */
export function buildSessions(offerings, { labLength = DEFAULT_LAB_LENGTH } = {}) {
  const sessions = []
  const unitMap = new Map() // unit id -> unit

  for (const offering of offerings) {
    const blocks = blockSizesFor(offering, labLength)
    const isLab = offering.kind === 'lab'

    blocks.forEach((length, blockIndex) => {
      const session = {
        id: `${offering.id}#${blockIndex}`,
        offeringId: offering.id,
        courseKey: offering.courseId ?? offering.courseTitle,
        courseTitle: offering.courseTitle,
        kind: offering.kind,
        groupLabel: offering.groupLabel ?? null,
        sectionIds: [...offering.sectionIds],
        teacherIds: [...(offering.teacherIds ?? [])],
        length,
        roomKind: offering.roomKind ?? (isLab ? 'lab' : 'classroom'),
        fixedRoomId: offering.fixedRoomId ?? null,
        electiveBlockId: offering.electiveBlockId ?? null,
        expectedStrength: offering.expectedStrength ?? null,
        blockIndex,
      }
      sessions.push(session)

      // Parallel elective groups share one unit; every other session is its own unit.
      const unitId =
        session.electiveBlockId != null ? `E${session.electiveBlockId}#${blockIndex}` : session.id
      if (!unitMap.has(unitId)) unitMap.set(unitId, { id: unitId, sessions: [] })
      unitMap.get(unitId).sessions.push(session)
    })
  }

  const units = [...unitMap.values()].map((unit) => {
    const lengths = new Set(unit.sessions.map((s) => s.length))
    if (lengths.size > 1) {
      throw new Error(
        `Elective block unit ${unit.id}: all parallel groups must have the same block length (got ${[...lengths].join(', ')})`,
      )
    }
    const sectionIds = [...new Set(unit.sessions.flatMap((s) => s.sectionIds))]
    return {
      ...unit,
      length: unit.sessions[0].length,
      sectionIds,
      tier: tierOf(unit.sessions, sectionIds),
      title: [...new Set(unit.sessions.map((s) => s.courseTitle))].join(' / '),
    }
  })

  return { sessions, units }
}
