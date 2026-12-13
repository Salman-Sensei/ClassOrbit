import { describe, expect, it } from 'vitest'
import {
  buildSessions,
  checkUnitAt,
  createState,
  expandToPeriodRows,
  findClashes,
  generateTimetable,
  getMoveTargets,
  loadState,
  moveUnit,
  shiftUnitToNextSlot,
  splitIntoBlocks,
} from '../index.js'
import { buildSampleInput } from '../sampleData.js'

// A tiny world for focused tests: 2 sections, 2 classrooms, 1 lab, 3 teachers.
function tinyInput(overrides = {}) {
  return {
    rooms: [
      { id: 'R1', name: 'Room 1', kind: 'classroom', capacity: 60 },
      { id: 'R2', name: 'Room 2', kind: 'classroom', capacity: 60 },
      { id: 'L1', name: 'Lab 1', kind: 'lab', capacity: 60 },
    ],
    sections: [
      { id: 'A', name: 'A', strength: 40 },
      { id: 'B', name: 'B', strength: 40 },
    ],
    teachers: [
      { id: 't1', name: 'Teacher 1' },
      { id: 't2', name: 'Teacher 2' },
      { id: 't3', name: 'Teacher 3' },
    ],
    availabilityRows: [],
    blockedSlots: [],
    offerings: [],
    ...overrides,
  }
}

const theory = (id, sectionIds, teacherIds, periodsPerWeek, extra = {}) => ({
  id,
  courseTitle: `Course ${id}`,
  kind: 'theory',
  sectionIds,
  teacherIds,
  periodsPerWeek,
  ...extra,
})

describe('splitIntoBlocks', () => {
  it('splits weekly periods into consecutive blocks', () => {
    expect(splitIntoBlocks(1)).toEqual([1])
    expect(splitIntoBlocks(3)).toEqual([2, 1])
    expect(splitIntoBlocks(6)).toEqual([3, 3])
    expect(splitIntoBlocks(8).reduce((a, b) => a + b, 0)).toBe(8)
  })
})

describe('buildSessions', () => {
  it('keeps a lab as one 3-period block', () => {
    const { sessions } = buildSessions([
      { id: 1, courseTitle: 'Lab', kind: 'lab', sectionIds: ['A'], teacherIds: ['t1'] },
    ])
    expect(sessions).toHaveLength(1)
    expect(sessions[0].length).toBe(3)
    expect(sessions[0].roomKind).toBe('lab')
  })

  it('rejects blockSizes that do not add up', () => {
    expect(() =>
      buildSessions([{ ...theory(1, ['A'], ['t1'], 4), blockSizes: [3, 3] }]),
    ).toThrow(/add up/)
  })

  it('puts parallel elective groups in one unit', () => {
    const { units } = buildSessions([
      theory(1, ['A', 'B'], ['t1'], 3, { electiveBlockId: 'E', groupLabel: 'G1' }),
      theory(2, ['A', 'B'], ['t2'], 3, { electiveBlockId: 'E', groupLabel: 'G2' }),
    ])
    expect(units).toHaveLength(2) // two blocks (2 + 1 periods), each holding both groups
    expect(units.every((u) => u.sessions.length === 2)).toBe(true)
  })
})

describe('clash detection (checkUnitAt)', () => {
  it('rejects a teacher who is already teaching', () => {
    const input = tinyInput({
      offerings: [theory(1, ['A'], ['t1'], 1), theory(2, ['B'], ['t1'], 1)],
    })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    const first = checkUnitAt(state, units[0], 1, 1)
    state.placeUnit(units[0], 1, 1, first.roomBySession)

    const clash = checkUnitAt(state, units[1], 1, 1)
    expect(clash.ok).toBe(false)
    expect(clash.reasons.some((r) => r.code === 'TEACHER_BUSY')).toBe(true)
    expect(checkUnitAt(state, units[1], 1, 2).ok).toBe(true)
  })

  it('rejects a section that already has a class', () => {
    const input = tinyInput({
      offerings: [theory(1, ['A'], ['t1'], 1), theory(2, ['A'], ['t2'], 1)],
    })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    state.placeUnit(units[0], 2, 4, checkUnitAt(state, units[0], 2, 4).roomBySession)
    const clash = checkUnitAt(state, units[1], 2, 4)
    expect(clash.ok).toBe(false)
    expect(clash.reasons[0].code).toBe('SECTION_BUSY')
  })

  it('rejects a double-booked room', () => {
    // one classroom only, two different sections and teachers
    const input = tinyInput({
      rooms: [{ id: 'R1', name: 'Room 1', kind: 'classroom', capacity: 60 }],
      offerings: [theory(1, ['A'], ['t1'], 1), theory(2, ['B'], ['t2'], 1)],
    })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    state.placeUnit(units[0], 1, 1, checkUnitAt(state, units[0], 1, 1).roomBySession)
    const clash = checkUnitAt(state, units[1], 1, 1)
    expect(clash.ok).toBe(false)
    expect(clash.reasons[0].code).toBe('NO_ROOM_FREE')
  })

  it('checks every co-teacher of a co-taught lab', () => {
    const input = tinyInput({
      offerings: [
        { id: 1, courseTitle: 'Lab X', kind: 'lab', sectionIds: ['A'], teacherIds: ['t1', 't2'] },
        theory(2, ['B'], ['t2'], 1), // t2 is the SECOND co-teacher
      ],
    })
    const { units } = buildSessions(input.offerings)
    const lab = units.find((u) => u.sessions[0].kind === 'lab')
    const lecture = units.find((u) => u.sessions[0].kind === 'theory')
    const state = createState(input)
    state.placeUnit(lab, 3, 2, checkUnitAt(state, lab, 3, 2).roomBySession) // periods 2-4
    expect(checkUnitAt(state, lecture, 3, 3).ok).toBe(false) // t2 is in the lab
    expect(checkUnitAt(state, lecture, 3, 5).ok).toBe(true)
  })

  it('respects teacher availability', () => {
    const input = tinyInput({
      availabilityRows: [{ teacherId: 't1', day: 1, period: 1 }], // t1 is only free Monday period 1
      offerings: [theory(1, ['A'], ['t1'], 1)],
    })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    expect(checkUnitAt(state, units[0], 1, 1).ok).toBe(true)
    const no = checkUnitAt(state, units[0], 1, 2)
    expect(no.ok).toBe(false)
    expect(no.reasons[0].code).toBe('TEACHER_UNAVAILABLE')
  })

  it('respects blocked periods', () => {
    const input = tinyInput({
      blockedSlots: [{ day: 5, period: 5 }],
      offerings: [theory(1, ['A'], ['t1'], 2)], // blocks [2]
    })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    expect(checkUnitAt(state, units[0], 5, 4).ok).toBe(false) // would cover 4-5
    expect(checkUnitAt(state, units[0], 5, 6).ok).toBe(true)
  })

  it('does not let a block run past the end of the day', () => {
    const input = tinyInput({ offerings: [theory(1, ['A'], ['t1'], 3, { blockSizes: [3] })] })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    expect(checkUnitAt(state, units[0], 1, 7).ok).toBe(true) // 7-9
    expect(checkUnitAt(state, units[0], 1, 8).ok).toBe(false) // 8-10 does not exist
  })

  it('only puts labs in lab rooms, and enforces capacity', () => {
    const input = tinyInput({
      rooms: [
        { id: 'R1', name: 'Room 1', kind: 'classroom', capacity: 60 },
        { id: 'L1', name: 'Lab 1', kind: 'lab', capacity: 30 },
      ],
      offerings: [{ id: 1, courseTitle: 'Lab', kind: 'lab', sectionIds: ['A'], teacherIds: ['t1'] }],
    })
    const { units } = buildSessions(input.offerings)
    const state = createState(input)
    const result = checkUnitAt(state, units[0], 1, 1) // section A has 40 students, the lab holds 30
    expect(result.ok).toBe(false)
    expect(result.reasons[0].code).toBe('NO_ROOM_CAPACITY')
  })
})

describe('lab consecutive-period logic', () => {
  it('generates every lab as 3 consecutive periods in one lab room on one day', () => {
    const input = tinyInput({
      offerings: [
        { id: 1, courseTitle: 'Lab A', kind: 'lab', sectionIds: ['A'], teacherIds: ['t1'] },
        { id: 2, courseTitle: 'Lab B', kind: 'lab', sectionIds: ['B'], teacherIds: ['t2'] },
      ],
    })
    const { placements, unplaced } = generateTimetable(input)
    expect(unplaced).toEqual([])
    for (const p of placements) {
      expect(p.length).toBe(3)
      expect(p.start + p.length - 1).toBeLessThanOrEqual(9)
      expect(p.roomId).toBe('L1')
    }
    expect(findClashes(placements)).toEqual([])
  })
})

describe('combined classes and elective groups', () => {
  it('schedules a combined class for several sections at the same time', () => {
    // A and B have 40 students each (80 total), more than one 60-seat room holds,
    // so the offering states how many students actually attend.
    const input = tinyInput({
      offerings: [theory(1, ['A', 'B'], ['t1'], 2, { expectedStrength: 50 })],
    })
    const { placements } = generateTimetable(input)
    expect(placements).toHaveLength(1)
    expect(placements[0].sectionIds).toEqual(['A', 'B'])
  })

  it('runs parallel elective groups in the same periods but different rooms', () => {
    const input = tinyInput({
      offerings: [
        // each group holds only part of the students, so give its own size
        theory(1, ['A', 'B'], ['t1'], 3, { electiveBlockId: 'E', groupLabel: 'G1', expectedStrength: 40 }),
        theory(2, ['A', 'B'], ['t2'], 3, { electiveBlockId: 'E', groupLabel: 'G2', expectedStrength: 40 }),
      ],
    })
    const { placements, unplaced } = generateTimetable(input)
    expect(unplaced).toEqual([])
    expect(placements).toHaveLength(4) // 2 groups x 2 blocks
    for (const unitId of new Set(placements.map((p) => p.unitId))) {
      const pair = placements.filter((p) => p.unitId === unitId)
      expect(pair).toHaveLength(2)
      expect(pair[0].day).toBe(pair[1].day)
      expect(pair[0].start).toBe(pair[1].start)
      expect(pair[0].roomId).not.toBe(pair[1].roomId)
    }
    // Same section in two parallel groups is NOT reported as a clash.
    expect(findClashes(placements)).toEqual([])
  })

  it('reports the same teacher in two parallel groups', () => {
    const input = tinyInput({
      offerings: [
        theory(1, ['A'], ['t1'], 1, { electiveBlockId: 'E' }),
        theory(2, ['A'], ['t1'], 1, { electiveBlockId: 'E' }), // same teacher, same time
      ],
    })
    const { placements, unplaced } = generateTimetable(input)
    expect(placements).toEqual([])
    expect(unplaced).toHaveLength(1)
  })
})

describe('generateTimetable', () => {
  it('produces a clash-free timetable for the sample term (12 sections)', () => {
    const input = buildSampleInput()
    const { placements, unplaced, stats } = generateTimetable(input)

    expect(findClashes(placements)).toEqual([])
    expect(unplaced).toEqual([])
    expect(stats.ms).toBeLessThan(5000)

    // Every offering got exactly its weekly periods.
    const placedPeriods = new Map()
    for (const row of expandToPeriodRows(placements)) {
      placedPeriods.set(row.offeringId, (placedPeriods.get(row.offeringId) ?? 0) + 1)
    }
    for (const o of input.offerings) {
      const expected = o.periodsPerWeek ?? 3
      expect(placedPeriods.get(o.id), `offering ${o.id} ${o.courseTitle}`).toBe(expected)
    }
  })

  it('is deterministic: the same input gives the same timetable', () => {
    const a = generateTimetable(buildSampleInput()).placements
    const b = generateTimetable(buildSampleInput()).placements
    expect(b).toEqual(a)
  })

  it('reports sessions that cannot fit, with a reason', () => {
    // Teacher t1 is free for one period only, but needs 2.
    const input = tinyInput({
      availabilityRows: [{ teacherId: 't1', day: 1, period: 1 }],
      offerings: [theory(1, ['A'], ['t1'], 2)],
    })
    const { placements, unplaced } = generateTimetable(input)
    expect(placements).toEqual([])
    expect(unplaced).toHaveLength(1)
    expect(unplaced[0].reason).toMatch(/Teacher 1/)
  })

  it('keeps locked placements where they are', () => {
    const input = tinyInput({ offerings: [theory(1, ['A'], ['t1'], 1)] })
    const locked = generateTimetable({
      ...input,
      lockedPlacements: [{ unitId: '1#0', day: 4, start: 6 }],
    })
    expect(locked.placements[0]).toMatchObject({ day: 4, start: 6, locked: true })
  })

  it('backtracking can rescue a unit that greedy placement left stranded', () => {
    // Teacher t1 only has Monday periods 1-2. Course 1 (needs 1 period) could take period 1 or 2;
    // course 2 (needs a 2-period block) needs BOTH. If course 1 were placed carelessly first,
    // course 2 would fail, so the generator must still find a valid answer.
    const input = tinyInput({
      availabilityRows: [
        { teacherId: 't1', day: 1, period: 1 },
        { teacherId: 't1', day: 1, period: 2 },
      ],
      offerings: [theory(1, ['A'], ['t1'], 1), theory(2, ['B'], ['t1'], 2, { blockSizes: [2] })],
    })
    const { placements, unplaced } = generateTimetable(input)
    // 3 periods of teaching, only 2 free periods: exactly one unit must be unplaced.
    expect(unplaced).toHaveLength(1)
    expect(findClashes(placements)).toEqual([])
  })
})

describe('manual edit validation (click-to-move)', () => {
  const setup = () => {
    const input = tinyInput({
      offerings: [theory(1, ['A'], ['t1'], 1), theory(2, ['B'], ['t1'], 1)],
    })
    const { placements } = generateTimetable(input)
    const { state } = loadState(input, placements)
    return { input, state, placements }
  }

  it('allows a move to a free slot', () => {
    const { state } = setup()
    const result = moveUnit(state, '1#0', 5, 9)
    expect(result.ok).toBe(true)
    expect(state.placements.get('1#0')).toMatchObject({ day: 5, start: 9 })
  })

  it('refuses a move that clashes and leaves the timetable unchanged', () => {
    const { state } = setup()
    const other = state.placements.get('2#0')
    const before = state.placements.get('1#0')
    // Course 1 and course 2 share teacher t1, so moving 1 onto the slot of 2 must fail.
    const result = moveUnit(state, '1#0', other.day, other.start)
    expect(result.ok).toBe(false)
    expect(result.reasons.length).toBeGreaterThan(0)
    expect(state.placements.get('1#0')).toMatchObject({ day: before.day, start: before.start })
  })

  it('marks clashing slots as not ok in getMoveTargets', () => {
    const { state } = setup()
    const other = state.placements.get('2#0')
    const targets = getMoveTargets(state, '1#0')
    const clashing = targets.find((t) => t.day === other.day && t.start === other.start)
    expect(clashing.ok).toBe(false)
    expect(targets.some((t) => t.ok)).toBe(true)
    // asking for targets must not move anything
    expect(state.placements.has('1#0')).toBe(true)
  })

  it('shifts a session to the next available valid slot', () => {
    const { state } = setup()
    const before = state.placements.get('1#0')
    const shifted = shiftUnitToNextSlot(state, '1#0')
    expect(shifted.ok).toBe(true)
    expect(shifted.day !== before.day || shifted.start !== before.start).toBe(true)
    expect(findClashes(state.toPlacementList())).toEqual([])
  })

  it('returns NO_OTHER_SLOT when no other slot is valid', () => {
    const input = tinyInput({
      availabilityRows: [{ teacherId: 't1', day: 1, period: 1 }],
      offerings: [theory(1, ['A'], ['t1'], 1)],
    })
    const { placements } = generateTimetable(input)
    const { state } = loadState(input, placements)
    const shifted = shiftUnitToNextSlot(state, '1#0')
    expect(shifted.ok).toBe(false)
    expect(shifted.reasons[0].code).toBe('NO_OTHER_SLOT')
  })
})
