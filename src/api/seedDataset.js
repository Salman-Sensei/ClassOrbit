// Builds a complete set of raw database rows from src/data/fall2026.js.
// The landing page proof section and the tests use this, so the real BSE data
// can be exercised without a database.

import { FALL_LEVELS, HOME_ROOMS, OFFERINGS, ROOMS, SECTION_STRENGTH } from '../data/fall2026.js'

export const TIME_SLOTS = [
  [1, '8:30 - 9:30'], [2, '9:30 - 10:30'], [3, '10:30 - 11:30'], [4, '11:30 - 12:30'], [5, '12:30 - 13:30'],
  [6, '13:30 - 14:30'], [7, '14:30 - 15:30'], [8, '15:30 - 16:30'], [9, '16:30 - 17:30'],
].map(([period, label]) => ({ period, label }))

export function buildRawDataset() {
  const semesters = [
    { id: 1, name: 'Fall 2026', kind: 'fall', year: 2026, is_active: true },
    { id: 2, name: 'Spring 2027', kind: 'spring', year: 2027, is_active: false },
  ]
  const levels = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, name: `BSE ${id}`, kind: id % 2 ? 'fall' : 'spring' }))
  const rooms = ROOMS.map(([name, kind, capacity], i) => ({ id: i + 1, name, kind, capacity, note: 'estimated capacity' }))
  const roomId = new Map(rooms.map((r) => [r.name, r.id]))

  const sections = []
  for (const level of levels) {
    for (const name of ['A', 'B', 'C']) {
      const code = `${level.id}${name}`
      sections.push({
        id: sections.length + 1,
        level_id: level.id,
        name,
        strength: SECTION_STRENGTH,
        home_room_id: HOME_ROOMS[code] ? roomId.get(HOME_ROOMS[code]) ?? null : null,
      })
    }
  }
  const sectionId = new Map(sections.map((s) => [`${s.level_id}${s.name}`, s.id]))

  const teacherNames = [...new Set(OFFERINGS.flatMap((o) => o.teachers))].sort()
  const teachers = teacherNames.map((name, i) => ({ id: i + 1, name, email: null, user_id: null }))
  const teacherId = new Map(teachers.map((t) => [t.name, t.id]))

  const courses = []
  const courseId = new Map()
  for (const o of OFFERINGS) {
    const key = `${o.course}|${o.kind}`
    if (!courseId.has(key)) {
      courses.push({ id: courses.length + 1, title: o.course, code: null, kind: o.kind })
      courseId.set(key, courses.length)
    }
  }

  const electiveBlocks = []
  const electiveId = new Map()
  const offerings = []
  const offering_sections = []
  const offering_teachers = []
  for (const o of OFFERINGS) {
    let elective = null
    if (o.elective) {
      if (!electiveId.has(o.elective.block)) {
        electiveBlocks.push({ id: electiveBlocks.length + 1, semester_id: 1, name: o.elective.block })
        electiveId.set(o.elective.block, electiveBlocks.length)
      }
      elective = electiveId.get(o.elective.block)
    }
    const id = offerings.length + 1
    offerings.push({
      id,
      semester_id: 1,
      course_id: courseId.get(`${o.course}|${o.kind}`),
      periods_per_week: o.blocks.reduce((a, b) => a + b, 0),
      block_sizes: o.blocks,
      room_kind: o.kind === 'lab' ? 'lab' : 'classroom',
      fixed_room_id: o.fixedRoom ? roomId.get(o.fixedRoom) : null,
      elective_block_id: elective,
      group_label: o.elective?.group ?? null,
      expected_size: o.size ?? null,
      note: null,
    })
    for (const code of o.sections) offering_sections.push({ offering_id: id, section_id: sectionId.get(code) })
    for (const name of o.teachers) offering_teachers.push({ offering_id: id, teacher_id: teacherId.get(name) })
  }

  return {
    semesters, levels, rooms, sections, teachers, courses,
    elective_blocks: electiveBlocks,
    offerings, offering_sections, offering_teachers,
    teacher_availability: [],
    blocked_slots: [],
    timetable_drafts: [],
    timetable_entries: [],
    notifications: [],
    profiles: [],
    time_slots: TIME_SLOTS,
    fallLevels: FALL_LEVELS,
  }
}
