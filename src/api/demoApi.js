// DEMO backend: the same interface as supabaseApi.js, but the data lives in the browser
// (seeded with the real BSE Fall 2026 data). It mimics what the database enforces: clash
// rejection on save, "only drafts can change", completeness check on publish, and
// role-based visibility. Handy for trying the app and for presenting without internet.
//
// Persistence: the demo data is kept in localStorage so a refresh does not lose your work.
// "Reset demo data" (Settings) wipes it.

import { findClashes } from '../scheduler/index.js'
import { rowsToPlacements } from './rows.js'
import { buildRawDataset } from './seedDataset.js'

const STORAGE_KEY = 'ttg-demo-v2'
const SESSION_KEY = 'ttg-demo-session-v2'

let db = load()
let session = readSession()
const authListeners = new Set()
const notifyListeners = new Set()

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return JSON.parse(saved)
  } catch { /* storage blocked: fall through to a fresh dataset */ }
  return buildRawDataset()
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)) } catch { /* ignore */ }
}
function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)) } catch { return null }
}
function writeSession(value) {
  session = value
  try {
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value))
    else localStorage.removeItem(SESSION_KEY)
  } catch { /* ignore */ }
  authListeners.forEach((cb) => cb(value))
}

const nextId = (rows) => rows.reduce((m, r) => Math.max(m, r.id ?? 0), 0) + 1
const clone = (x) => JSON.parse(JSON.stringify(x))
const fail = (message) => { throw new Error(message) }
const me = () => session?.profile
const requireCoordinator = () => { if (me()?.role !== 'coordinator') fail('Only the coordinator can do this') }

// ---- a table can only be deleted when nothing points at it (like foreign keys) ----
const REFERENCES = {
  teachers: [['offering_teachers', 'teacher_id']],
  sections: [['offering_sections', 'section_id']],
  courses: [['offerings', 'course_id']],
  rooms: [['timetable_entries', 'room_id']],
}

const demoProfiles = () => ({
  coordinator: { id: 'demo-coordinator', full_name: 'Advisor Demo', email: 'advisor@demo.local', role: 'coordinator', teacher_id: null, section_id: null },
  faculty: { id: 'demo-faculty', full_name: 'Engr Ramsha Mashood (demo)', email: 'ramsha@demo.local', role: 'faculty', teacher_id: db.teachers.find((t) => t.name === 'Engr Ramsha Mashood')?.id ?? null, section_id: null },
  student: { id: 'demo-student', full_name: 'BSE 1A student (demo)', email: 'student@demo.local', role: 'student', teacher_id: null, section_id: db.sections.find((s) => s.level_id === 1 && s.name === 'A')?.id ?? null },
})

function entryRowsFor(timetableId) {
  const offeringsById = new Map(db.offerings.map((o) => [o.id, o]))
  const coursesById = new Map(db.courses.map((c) => [c.id, c]))
  return db.timetable_entries
    .filter((e) => e.timetable_id === timetableId)
    .map((e) => {
      const offering = offeringsById.get(e.offering_id)
      const course = coursesById.get(offering.course_id)
      return { ...e, course_title: course.title, course_kind: course.kind, group_label: offering.group_label }
    })
}

export default {
  mode: 'demo',

  // ------------------------------------------------------------------ auth
  auth: {
    async getSession() { return session },
    async signIn() { fail('Demo mode: use the role buttons to sign in.') },
    async signUp() { fail('Demo mode: add your Supabase keys to .env to create real accounts.') },
    async demoSignIn(role) {
      const profile = demoProfiles()[role]
      writeSession({ user: { id: profile.id, email: profile.email }, profile })
    },
    async signOut() { writeSession(null) },
    onChange(cb) { authListeners.add(cb); return () => authListeners.delete(cb) },
  },

  profiles: {
    async updateMine(patch) {
      if (!session) return
      const profile = { ...session.profile, ...patch, role: session.profile.role, teacher_id: session.profile.teacher_id }
      writeSession({ ...session, profile })
    },
    async list() {
      requireCoordinator()
      return Object.values(demoProfiles())
    },
    async update() { fail('Demo mode: user roles are fixed.') },
  },

  // ------------------------------------------------------------------ reference data
  async loadRaw() { return clone(db) },
  async resetDemo() {
    db = buildRawDataset()
    persist()
  },

  table: {
    async insert(table, row) {
      requireCoordinator()
      const created = { ...row, id: nextId(db[table]) }
      db[table].push(created)
      persist()
      return clone(created)
    },
    async update(table, id, patch) {
      requireCoordinator()
      const row = db[table].find((r) => r.id === id) ?? fail('Row not found')
      Object.assign(row, patch)
      persist()
      return clone(row)
    },
    async remove(table, id) {
      requireCoordinator()
      for (const [other, column] of REFERENCES[table] ?? []) {
        if (db[other].some((r) => r[column] === id)) fail('This is still used by an offering or timetable. Remove those first.')
      }
      db[table] = db[table].filter((r) => r.id !== id)
      persist()
    },
  },

  semesters: {
    async setActive(id) {
      requireCoordinator()
      db.semesters.forEach((s) => { s.is_active = s.id === id })
      persist()
    },
  },

  offerings: {
    async save(offering, sectionIds, teacherIds) {
      requireCoordinator()
      if (!sectionIds.length) fail('An offering needs at least one section')
      if (offering.block_sizes && offering.block_sizes.reduce((a, b) => a + b, 0) !== offering.periods_per_week) {
        fail(`Block sizes must add up to the periods per week (${offering.periods_per_week})`)
      }
      let row
      if (offering.id) {
        row = db.offerings.find((o) => o.id === offering.id) ?? fail('Offering not found')
        Object.assign(row, offering)
      } else {
        row = { ...offering, id: nextId(db.offerings) }
        db.offerings.push(row)
      }
      db.offering_sections = db.offering_sections.filter((x) => x.offering_id !== row.id)
      db.offering_teachers = db.offering_teachers.filter((x) => x.offering_id !== row.id)
      sectionIds.forEach((section_id) => db.offering_sections.push({ offering_id: row.id, section_id }))
      teacherIds.forEach((teacher_id) => db.offering_teachers.push({ offering_id: row.id, teacher_id }))
      persist()
      return row.id
    },
    async remove(id) {
      requireCoordinator()
      if (db.timetable_entries.some((e) => e.offering_id === id)) fail('This offering is in a timetable. Delete that timetable first.')
      db.offerings = db.offerings.filter((o) => o.id !== id)
      db.offering_sections = db.offering_sections.filter((x) => x.offering_id !== id)
      db.offering_teachers = db.offering_teachers.filter((x) => x.offering_id !== id)
      persist()
    },
  },

  availability: {
    async setTeacher(teacherId, slots) {
      requireCoordinator()
      db.teacher_availability = db.teacher_availability.filter((a) => a.teacher_id !== teacherId)
      slots.forEach(({ day, period }) => db.teacher_availability.push({ teacher_id: teacherId, day, period }))
      persist()
    },
  },
  blocked: {
    async set(semesterId, slots) {
      requireCoordinator()
      db.blocked_slots = db.blocked_slots.filter((b) => b.semester_id !== semesterId)
      slots.forEach(({ day, period, reason }) => db.blocked_slots.push({ semester_id: semesterId, day, period, reason: reason ?? null }))
      persist()
    },
  },

  // ------------------------------------------------------------------ timetables
  timetables: {
    async list(semesterId) {
      const isCoordinator = me()?.role === 'coordinator'
      return clone(db.timetable_drafts
        .filter((t) => t.semester_id === semesterId && (isCoordinator || t.status === 'published'))
        .sort((a, b) => b.version - a.version))
    },

    async load(id) {
      const draft = db.timetable_drafts.find((t) => t.id === id) ?? fail('Timetable not found')
      const profile = me()
      if (profile?.role !== 'coordinator' && draft.status !== 'published') fail('This timetable is not published yet')
      let placements = rowsToPlacements(entryRowsFor(id))
      // what Row Level Security does in the real database
      if (profile?.role === 'faculty') placements = placements.filter((p) => p.teacherIds.includes(profile.teacher_id))
      if (profile?.role === 'student') placements = placements.filter((p) => p.sectionIds.includes(profile.section_id))
      return { draft: clone(draft), placements: clone(placements) }
    },

    async save({ semesterId, timetableId, rows, unplaced, note }) {
      requireCoordinator()
      // the database refuses clashes with UNIQUE constraints; the demo re-checks them here
      const placements = rowsToPlacements(rows.map((r) => ({
        session_key: r.sessionKey, unit_key: r.unitKey, offering_id: r.offeringId, day: r.day, period: r.period,
        block_start: r.blockStart, block_length: r.blockLength, is_locked: r.isLocked, room_id: r.roomId,
        teacher_ids: r.teacherIds, section_ids: r.sectionIds,
      })))
      const clashes = findClashes(placements)
      if (clashes.length) fail(`Clash: ${clashes[0].kind} ${clashes[0].id} is used twice (day ${clashes[0].day}, period ${clashes[0].period})`)

      let draft
      if (timetableId == null) {
        const version = Math.max(0, ...db.timetable_drafts.filter((t) => t.semester_id === semesterId).map((t) => t.version)) + 1
        draft = { id: nextId(db.timetable_drafts), semester_id: semesterId, version, status: 'draft', unplaced: [], note: null, created_at: new Date().toISOString(), published_at: null }
        db.timetable_drafts.push(draft)
      } else {
        draft = db.timetable_drafts.find((t) => t.id === timetableId)
        if (!draft || draft.status !== 'draft') fail('Only a draft timetable can be changed')
      }
      draft.unplaced = unplaced ?? []
      if (note) draft.note = note
      db.timetable_entries = db.timetable_entries.filter((e) => e.timetable_id !== draft.id)
      let id = nextId(db.timetable_entries)
      for (const r of rows) {
        db.timetable_entries.push({
          id: id++, timetable_id: draft.id, session_key: r.sessionKey, unit_key: r.unitKey, offering_id: r.offeringId,
          day: r.day, period: r.period, room_id: r.roomId, block_start: r.blockStart, block_length: r.blockLength,
          is_locked: Boolean(r.isLocked), teacher_ids: r.teacherIds, section_ids: r.sectionIds,
        })
      }
      persist()
      return draft.id
    },

    async publish(id) {
      requireCoordinator()
      const draft = db.timetable_drafts.find((t) => t.id === id) ?? fail('Timetable not found')
      if (draft.status !== 'draft') fail(`Timetable ${id} is already ${draft.status}`)
      const missing = db.offerings.filter((o) => o.semester_id === draft.semester_id &&
        db.timetable_entries.filter((e) => e.timetable_id === id && e.offering_id === o.id).length !== o.periods_per_week).length
      if (missing > 0) fail(`Cannot publish: ${missing} offering(s) are not fully scheduled`)

      db.timetable_drafts.filter((t) => t.semester_id === draft.semester_id && t.status === 'published').forEach((t) => { t.status = 'archived' })
      draft.status = 'published'
      draft.published_at = new Date().toISOString()

      const profiles = Object.values(demoProfiles()).filter((p) => p.role !== 'coordinator')
      const entries = db.timetable_entries.filter((e) => e.timetable_id === id)
      for (const p of profiles) {
        const affected = entries.some((e) => e.teacher_ids.includes(p.teacher_id) || e.section_ids.includes(p.section_id))
        if (affected) {
          db.notifications.push({ id: nextId(db.notifications), user_id: p.id, title: 'Timetable published', body: `A new timetable (version ${draft.version}) has been published.`, timetable_id: id, is_read: false, created_at: new Date().toISOString() })
        }
      }
      persist()
      notifyListeners.forEach((cb) => cb())
    },

    async remove(id) {
      requireCoordinator()
      const draft = db.timetable_drafts.find((t) => t.id === id)
      if (draft && draft.status !== 'draft') fail('Published timetables cannot be deleted')
      db.timetable_drafts = db.timetable_drafts.filter((t) => t.id !== id)
      db.timetable_entries = db.timetable_entries.filter((e) => e.timetable_id !== id)
      persist()
    },
  },

  // ------------------------------------------------------------------ notifications
  notifications: {
    async list() { return clone(db.notifications.filter((n) => n.user_id === me()?.id).sort((a, b) => b.id - a.id)) },
    async markRead(id) { const n = db.notifications.find((x) => x.id === id); if (n) n.is_read = true; persist() },
    async markAllRead() { db.notifications.filter((n) => n.user_id === me()?.id).forEach((n) => { n.is_read = true }); persist() },
    subscribe(cb) { notifyListeners.add(cb); return () => notifyListeners.delete(cb) },
  },
}
