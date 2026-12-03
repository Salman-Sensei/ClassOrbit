// Converts raw database rows into the plain objects the scheduler expects.
// Both backends (Supabase and the in-browser demo) return the same raw rows,
// so this one file is the only place that knows both shapes.

/** "1A": level number + section letter. */
export const sectionCode = (section) => `${section.level_id}${section.name}`

/**
 * @param {object} raw       rows from the tables: semesters, levels, rooms, sections, teachers, courses,
 *                           offerings, offering_sections, offering_teachers, teacher_availability, blocked_slots
 * @param {number} semesterId
 * @returns {object}  input for generateTimetable() / loadState()
 */
export function buildSchedulerInput(raw, semesterId) {
  const semester = raw.semesters.find((s) => s.id === semesterId)
  if (!semester) throw new Error(`Semester ${semesterId} not found`)

  // Fall teaches levels 1,3,5,7 and Spring teaches 2,4,6,8, so only those sections take part.
  const levelIds = new Set(raw.levels.filter((l) => l.kind === semester.kind).map((l) => l.id))
  const sections = raw.sections
    .filter((s) => levelIds.has(s.level_id))
    .map((s) => ({ id: s.id, name: `BSE ${sectionCode(s)}`, strength: s.strength, homeRoomId: s.home_room_id ?? undefined }))

  const coursesById = new Map(raw.courses.map((c) => [c.id, c]))
  const group = (rows, key, value) => {
    const map = new Map()
    for (const row of rows) {
      if (!map.has(row[key])) map.set(row[key], [])
      map.get(row[key]).push(row[value])
    }
    return map
  }
  const sectionsOf = group(raw.offering_sections, 'offering_id', 'section_id')
  const teachersOf = group(raw.offering_teachers, 'offering_id', 'teacher_id')

  const offerings = raw.offerings
    .filter((o) => o.semester_id === semesterId)
    .map((o) => {
      const course = coursesById.get(o.course_id)
      return {
        id: o.id,
        courseId: o.course_id,
        courseTitle: course.title,
        kind: course.kind,
        sectionIds: sectionsOf.get(o.id) ?? [],
        teacherIds: teachersOf.get(o.id) ?? [],
        periodsPerWeek: o.periods_per_week,
        blockSizes: o.block_sizes ?? undefined,
        roomKind: o.room_kind,
        fixedRoomId: o.fixed_room_id ?? undefined,
        electiveBlockId: o.elective_block_id ?? undefined,
        groupLabel: o.group_label ?? undefined,
        expectedStrength: o.expected_size ?? undefined,
      }
    })
    .filter((o) => o.sectionIds.length > 0)

  return {
    offerings,
    rooms: raw.rooms.map((r) => ({ id: r.id, name: r.name, kind: r.kind, capacity: r.capacity })),
    sections,
    teachers: raw.teachers.map((t) => ({ id: t.id, name: t.name })),
    availabilityRows: raw.teacher_availability.map((a) => ({ teacherId: a.teacher_id, day: a.day, period: a.period })),
    blockedSlots: raw.blocked_slots.filter((b) => b.semester_id === semesterId).map((b) => ({ day: b.day, period: b.period })),
  }
}
