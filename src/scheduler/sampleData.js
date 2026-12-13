// TEST DATA ONLY. These teachers and courses are invented so the scheduler can be run and
// tested without a database. They are NOT the department's real data (that comes from the
// PDF in Phase 2). The shapes match what src/api will load from Supabase.
//
// buildSampleInput() creates one Fall-style term: levels 1, 3, 5, 7 with sections A, B, C
// (12 sections) and covers every special case from the real timetables:
//   * a combined class (3 sections together)
//   * parallel elective groups (different rooms and teachers, same periods)
//   * co-taught labs (two teachers)
//   * a session with no teacher (FYP style)
//   * a lab with a fixed room

export const ROOMS = [
  ...['E-201', 'E-202', 'E-203', 'E-204', 'E-207', 'E-208', 'E-209', 'E-210', 'E-222'].map((name, i) => ({
    id: `R${i + 1}`,
    name,
    kind: 'classroom',
    capacity: 60,
  })),
  ...['Software Application Lab', 'Software Design Lab', 'Web & Multimedia Lab', 'DLD Lab', 'Applied Physics Lab'].map(
    (name, i) => ({ id: `L${i + 1}`, name, kind: 'lab', capacity: 60 }),
  ),
]

export function buildSampleInput() {
  const levels = [1, 3, 5, 7]
  const letters = ['A', 'B', 'C']

  const sections = []
  for (const level of levels) {
    letters.forEach((letter, i) => {
      sections.push({
        id: `${level}${letter}`,
        name: `BSE ${level}${letter}`,
        strength: 45,
        // classes tend to stay in one "home" classroom
        homeRoomId: ROOMS[((level - 1) / 2) * 0 + i + (level > 4 ? 3 : 0)]?.id,
      })
    })
  }

  // 14 invented teachers; shared across levels, as in real life.
  const teachers = Array.from({ length: 14 }, (_, i) => ({ id: `T${i + 1}`, name: `Sample Teacher ${i + 1}` }))
  let nextTeacher = 0
  const pickTeacher = () => teachers[nextTeacher++ % teachers.length].id

  const offerings = []
  let nextId = 1
  const add = (o) => offerings.push({ id: nextId++, kind: 'theory', teacherIds: [], ...o })

  for (const level of levels) {
    for (const letter of letters) {
      const sec = `${level}${letter}`
      // 3 ordinary theory courses with different weekly loads
      add({ courseTitle: `L${level} Core A`, sectionIds: [sec], teacherIds: [pickTeacher()], periodsPerWeek: 3 })
      add({ courseTitle: `L${level} Core B`, sectionIds: [sec], teacherIds: [pickTeacher()], periodsPerWeek: 2 })
      add({ courseTitle: `L${level} Core C`, sectionIds: [sec], teacherIds: [pickTeacher()], periodsPerWeek: 3 })
      // a lab, co-taught by two teachers
      add({
        courseTitle: `L${level} Lab`,
        kind: 'lab',
        sectionIds: [sec],
        teacherIds: [pickTeacher(), pickTeacher()],
      })
    }
  }

  // Combined class: level 1 sections together
  add({
    courseTitle: 'Level 1 Shared Course',
    sectionIds: ['1A', '1B', '1C'],
    teacherIds: [pickTeacher()],
    periodsPerWeek: 2,
    roomKind: 'classroom',
    expectedStrength: 55,
  })

  // Parallel electives (level 5): two groups, same periods, different rooms and teachers
  for (const [group, title] of [
    ['Group 1', 'Elective: Media'],
    ['Group 2', 'Elective: Finance'],
  ]) {
    add({
      courseTitle: title,
      groupLabel: group,
      sectionIds: ['5A', '5B', '5C'],
      teacherIds: [pickTeacher()],
      periodsPerWeek: 3,
      electiveBlockId: 'L5',
      expectedStrength: 55,
    })
  }

  // Parallel electives (level 7): four groups
  for (const [group, title] of [
    ['Group 1', 'Elective: DevOps'],
    ['Group 2', 'Elective: Quantum'],
    ['Group 3', 'Elective: Embedded'],
    ['Group 4', 'Elective: MLOps'],
  ]) {
    add({
      courseTitle: title,
      groupLabel: group,
      sectionIds: ['7A', '7B', '7C'],
      teacherIds: [pickTeacher()],
      periodsPerWeek: 3,
      electiveBlockId: 'L7',
      expectedStrength: 40,
    })
  }

  // FYP: no teacher on the timetable, one 3-period slot per section
  for (const letter of letters) {
    add({ courseTitle: 'Final Year Project', sectionIds: [`7${letter}`], teacherIds: [], periodsPerWeek: 3 })
  }

  // A lab that must be in one particular room
  add({
    courseTitle: 'Applied Physics Lab',
    kind: 'lab',
    sectionIds: ['1A'],
    teacherIds: [pickTeacher()],
    fixedRoomId: 'L5',
  })

  return { offerings, rooms: ROOMS, sections, teachers, availabilityRows: [], blockedSlots: [] }
}
