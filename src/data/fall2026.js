// =====================================================================
// REAL DATA: BSE Fall 2026 (levels 1, 3, 5, 7), Bahria University Karachi.
// Transcribed by hand from the department's aSc Timetables PDF
// (docs/reference/TT_SE_fall_and_Spring_seprate.pdf).
//
// What was copied from the PDF: courses, teachers, which sections take what,
// weekly periods and how they are split into blocks, lab rooms, combined classes
// and elective groups.
// What was NOT in the PDF (so these are editable demo values): room capacities,
// section strength, teacher availability.
// The days and periods in the PDF are NOT copied: the generator makes its own timetable.
//
// This file is the single source of truth. The demo mode loads it directly and
// `npm run seed:sql` turns it into supabase/seed.sql.
// =====================================================================

/** [name, kind, capacity]. Classrooms seat 45, labs 50 (from the advisor). NO hall for now  */
export const ROOMS = [
  ['E-201', 'classroom', 45],
  ['E-202', 'classroom', 45],
  ['E-203', 'classroom', 45],
  ['E-204', 'classroom', 45],
  ['E-207', 'classroom', 45],
  ['E-208', 'classroom', 45],
  ['E-209', 'classroom', 45],
  ['E-210', 'classroom', 45],
  ['E-222', 'classroom', 45],
  ['Software Application Lab', 'lab', 50],
  ['Software Design Lab', 'lab', 50],
  ['Web & Multimedia Lab', 'lab', 50],
  ['DLD Lab', 'lab', 50],
  ['Applied Physics Lab', 'lab', 50],
]

export const SECTION_STRENGTH = 35 // sections have 32 to 37 students (from the advisor)

/** Soft home-room preferences observed from the department PDF. */
export const HOME_ROOMS = {
  '1A': 'E-208',
  '1B': 'E-209',
  '1C': 'E-210',
  '3A': 'E-222',
  '3B': 'E-202',
  '3C': 'E-204',
  '5A': 'E-207',
  '5B': 'E-208',
  '5C': 'E-203',
  '7A': 'E-207',
  '7B': 'E-202',
  '7C': 'E-203',
}

const PHYSICS = 'Applied Physics Lab'
const APP = 'Software Application Lab'
const DESIGN = 'Software Design Lab'
const WEB = 'Web & Multimedia Lab'
const DLD = 'DLD Lab'

// Teachers appear in the PDF with inconsistent spellings ("Engr Ramsha" / "Engr Ramsha Mashood",
// "Dr M Raazi" / "DR. SYED M KHALIQ-UR-RAHMAN RAAZI"). One real person = one name here.
const MUSHTAQ = 'Sir Mushtaq Ahmed'
const SADAF = 'Ms Sadaf Shahid'
const SABA = 'Ms Saba Badruddin'
const ASMAT = 'Sir Asmat Khan'
const SANIYA = 'Engr Saniya Sarim'
const MISBAH = 'Engr Misbah Perveen'
const SOHAIB = 'Engr Sohaib Naseem'
const RAMSHA = 'Engr Ramsha Mashood'
const NOOR = 'Engr Noor'
const SADIA = 'Ms Sadia Tariq'
const MUHAMMAD_ALI = 'Engr Muhammad Ali'
const LAILA = 'Engr Laila Nadeem'
const SALAHUDDIN = 'Dr Salahuddin Shaikh'
const AMMARA = 'Engr Ammara Naz'
const MEHMOOD = 'Sir Mehmood Hussain'
const M_HUSSAIN = 'Dr Muhammad Hussain'
const ZAKIR = 'Dr Zakir Shah'
const GHULAM = 'Dr Ghulam Muhammad'
const AMJAD = 'Sir Amjad Jumani'
const HINA = 'Dr Hina Shakir'
const BUSHRA = 'Dr Bushra Fazal'
const MUNIBA = 'Engr Muniba Humayun'
const AAMANA = 'Engr Aamana'
const QAMAR = 'Dr Qamaruddin Memon'
const FAIZ = 'Engr Faiz ul Haq Zia'
const RAAZI = 'Dr Syed M Khaliq-ur-Rahman Raazi'
const ISMAIL = 'Engr Ismail Mansoor'
const WAJIHA = 'Engr Wajiha'
const REEMA = 'Engr Reema Qaiser Khan'
const NAUMAN = 'Engr Nauman'
const ALIA = 'Ms Alia Mehmood'
const NAJEEHA = 'Ms Najeeha'
const KHURRAM = 'Sir Khurram Nasir'
const GHAZANFER = 'Sir Ghazanfer Inam'
const NOMAN = 'Engr Noman Ahmed'
const HASHIM = 'Engr Hashim'
const HAMZA = 'Engr Hamza'
const ADNAN = 'Engr Adnan ur Rehman'
const MAJID = 'Engr Majid Kaleem'
const FAISAL = 'Engr Muhammad Faisal'
const MAHAWISH = 'Dr Mahawish'
const AAMIR = 'Engr Aamir Khan'
const FIZZA = 'Engr Fizza'
const ANI = 'Ms Ani Haider'

/**
 * One offering = "this course, for these sections, with these teachers, in these blocks".
 *   blocks:   periods in each lesson, e.g. [1,1,1] = three 1-period lessons, [2] = one 2-period lesson
 *   fixedRoom: a room the PDF always uses for this course (labs); otherwise the solver picks
 *   elective: { block, group } for parallel elective groups
 *   size:     students attending (needed for combined classes and elective groups)
 */
const theory = (sec, course, teachers, blocks, extra = {}) => ({
  course, kind: 'theory', sections: [sec], teachers, blocks, ...extra,
})
const lab = (sec, course, teachers, fixedRoom = null, extra = {}) => ({
  course, kind: 'lab', sections: [sec], teachers, blocks: [3], fixedRoom, ...extra,
})

const level1 = (sec, o) => [
  theory(sec, 'Pakistan Studies', [MUSHTAQ], [2]),
  theory(sec, 'Functional English', [o.english], [1, 1, 1]),
  theory(sec, 'Applied Physics', [ASMAT], [2]),
  lab(sec, 'Applied Physics Lab', [SANIYA], PHYSICS),
  theory(sec, 'Applications of ICT', [o.ict], [2]),
  lab(sec, 'Applications of ICT Lab', o.ictLab, WEB),
  theory(sec, 'Computer Programming', [RAMSHA], [1, 1, 1]),
  lab(sec, 'Computer Programming Lab', [NOOR, RAMSHA], APP),
  theory(sec, 'Occupational Health and Safety', [SADIA], [1]),
]

const level7 = (sec, o) => [
  theory(sec, 'Numerical Analysis', [ADNAN], [2]),
  theory(sec, 'Software Project Management', [MAJID], [1, 1, 1]),
  theory(sec, 'Engineering Management', [o.em], [1, 1, 1]),
  theory(sec, 'Information Security', [o.infosec], [1, 1, 1]),
  lab(sec, 'Numerical Analysis Lab', o.naLab),
  lab(sec, 'FYP', [], null),
  theory(sec, 'Project I', [], [2]),
]

export const OFFERINGS = [
  // ---------------- Level 1 ----------------
  ...level1('1A', { english: SADAF, ict: MISBAH, ictLab: [SOHAIB, MISBAH] }),
  ...level1('1B', { english: SADAF, ict: MISBAH, ictLab: [SOHAIB, MISBAH] }),
  ...level1('1C', { english: SABA, ict: SOHAIB, ictLab: [SOHAIB] }),
  // Combined class for Pre-Medical students across 1A, 1B, 1C (subset <= 40 students, fits standard 45-seat room)
  { course: 'Math for Pre Medical', kind: 'theory', sections: ['1A', '1B', '1C'], teachers: [MUHAMMAD_ALI], blocks: [3, 3], size: 40 },

  // ---------------- Level 3 ----------------
  theory('3A', 'Data Structures & Algorithms', [LAILA], [1, 1, 1]),
  theory('3A', 'Software Requirement Engineering', [SALAHUDDIN], [1, 1, 1]),
  lab('3A', 'Data Structures & Algorithms Lab', [AMMARA, LAILA]),
  theory('3A', 'Civics and Community Engagement', [MEHMOOD], [2]),
  theory('3A', 'Probability & Statistics', [M_HUSSAIN], [1, 1, 1]),
  theory('3A', 'Pakistan Studies', [ZAKIR], [2]),
  theory('3A', 'Computer Architecture and Logic Design', [GHULAM], [1, 1, 1]),
  lab('3A', 'Computer Architecture and Logic Design Lab', [NOOR, GHULAM]),

  theory('3B', 'Computer Architecture and Logic Design', [GHULAM], [1, 1, 1]),
  lab('3B', 'Computer Architecture and Logic Design Lab', [AMJAD, GHULAM]),
  theory('3B', 'Probability & Statistics', [HINA], [1, 1, 1]),
  theory('3B', 'Civics and Community Engagement', [MEHMOOD], [2]),
  theory('3B', 'Data Structures & Algorithms', [BUSHRA], [1, 1, 1]),
  theory('3B', 'Software Requirement Engineering', [SALAHUDDIN], [1, 1, 1]),
  theory('3B', 'Pakistan Studies', [ZAKIR], [2]),
  lab('3B', 'Data Structures & Algorithms Lab', [AMMARA, BUSHRA]),

  theory('3C', 'Data Structures & Algorithms', [MUNIBA], [1, 1, 1]),
  theory('3C', 'Computer Architecture and Logic Design', [GHULAM], [1, 1, 1]),
  theory('3C', 'Civics and Community Engagement', [MEHMOOD], [2]),
  lab('3C', 'Computer Architecture and Logic Design Lab', [NOOR, GHULAM]),
  theory('3C', 'Probability & Statistics', [MUHAMMAD_ALI], [1, 1, 1]),
  theory('3C', 'Software Requirement Engineering', [SALAHUDDIN], [1, 1, 1]),
  theory('3C', 'Pakistan Studies', [ZAKIR], [2]),
  lab('3C', 'Data Structures & Algorithms Lab', [AMMARA, MUNIBA]),

  // ---------------- Level 5 ----------------
  // 5A
  lab('5A', 'Artificial Intelligence Lab', [AAMANA], WEB),
  theory('5A', 'Embedded System Design', [QAMAR], [2]),
  theory('5A', 'Formal Methods in Software Engineering', [FAIZ], [1, 1, 1]),
  theory('5A', 'Computer Communication & Networks', [RAAZI], [1, 1, 1]),
  lab('5A', 'Computer Communication & Networks Lab', [SANIYA, RAAZI], APP),
  lab('5A', 'Embedded System Design Lab', [ISMAIL, QAMAR], DLD),
  theory('5A', 'Software Construction', [WAJIHA], [2]),
  theory('5A', 'Artificial Intelligence', [REEMA], [2]),
  lab('5A', 'Software Construction Lab', [NAUMAN, WAJIHA], DESIGN),
  theory('5A', 'Accounting & Finance', [KHURRAM], [2]),
  // 5B
  theory('5B', 'Computer Communication & Networks', [RAAZI], [1, 1, 1]),
  theory('5B', 'Artificial Intelligence', [REEMA], [2]),
  theory('5B', 'Formal Methods in Software Engineering', [FAIZ], [1, 1, 1]),
  theory('5B', 'Embedded System Design', [QAMAR], [2]),
  lab('5B', 'Artificial Intelligence Lab', [AAMANA], WEB),
  theory('5B', 'Software Construction', [WAJIHA], [2]),
  lab('5B', 'Embedded System Design Lab', [ISMAIL, QAMAR], DLD),
  lab('5B', 'Software Construction Lab', [NAUMAN, WAJIHA], DESIGN),
  lab('5B', 'Computer Communication & Networks Lab', [SANIYA, RAAZI], APP),
  // 5C
  theory('5C', 'Formal Methods in Software Engineering', [FAIZ], [1, 1, 1]),
  theory('5C', 'Computer Communication & Networks', [RAAZI], [1, 1, 1]),
  lab('5C', 'Computer Communication & Networks Lab', [HASHIM, RAAZI], APP),
  lab('5C', 'Software Construction Lab', [NAUMAN, WAJIHA], DESIGN),
  theory('5C', 'Embedded System Design', [NOMAN], [2]),
  theory('5C', 'Software Construction', [WAJIHA], [2]),
  theory('5C', 'Artificial Intelligence', [REEMA], [2]),
  lab('5C', 'Artificial Intelligence Lab', [NAUMAN, REEMA], WEB),
  lab('5C', 'Embedded System Design Lab', [HAMZA], DLD),
  // Separate sections for Introduction to Psychology (max 40 students per classroom rule)
  theory('5A', 'Introduction to Psychology', [ALIA], [2]),
  theory('5B', 'Introduction to Psychology', [ALIA], [2]),
  theory('5C', 'Introduction to Psychology', [ALIA], [2]),
  // parallel electives: both groups run in the same period, in different rooms
  { course: 'Introduction to Media', kind: 'theory', sections: ['5A', '5B', '5C'], teachers: [NAJEEHA], blocks: [1], size: 40, elective: { block: 'Level 5 elective', group: 'Group 1' } },
  { course: 'Accounting & Finance', kind: 'theory', sections: ['5B', '5C'], teachers: [GHAZANFER], blocks: [1], size: 40, elective: { block: 'Level 5 elective', group: 'Group 2' } },

  // ---------------- Level 7 ----------------
  ...level7('7A', { em: AMMARA, infosec: LAILA, naLab: [HASHIM, ADNAN] }),
  ...level7('7B', { em: AAMIR, infosec: MAHAWISH, naLab: [FIZZA, ADNAN] }),
  theory('7B', 'DevOps', [FAISAL], [1, 1, 1]), // DevOps is a core course for 7B only
  ...level7('7C', { em: AAMIR, infosec: LAILA, naLab: [ANI] }),
  // parallel electives for level 7 (no teacher is printed on the PDF for these)
  { course: 'DevOps', kind: 'theory', sections: ['7A', '7C'], teachers: [], blocks: [2, 1], size: 40, elective: { block: 'Level 7 electives', group: 'Group 1' } },
  { course: 'Quantum C', kind: 'theory', sections: ['7A', '7B', '7C'], teachers: [], blocks: [2, 1], size: 40, elective: { block: 'Level 7 electives', group: 'Group 2' } },
  { course: 'DE&S', kind: 'theory', sections: ['7A', '7B', '7C'], teachers: [], blocks: [2, 1], size: 40, elective: { block: 'Level 7 electives', group: 'Group 3' } },
  { course: 'MLops', kind: 'theory', sections: ['7A', '7B', '7C'], teachers: [], blocks: [2, 1], size: 40, elective: { block: 'Level 7 electives', group: 'Group 4' } },
]

export const FALL_LEVELS = [1, 3, 5, 7]
