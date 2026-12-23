// The backend: Supabase.
// Rule of thumb for the whole file: plain reads and writes use supabase-js directly;
// anything that must be all-or-nothing calls a SQL function (see supabase/migrations/..._functions.sql).

import { createClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../config/env.js'
import { rowsToPlacements } from './rows.js'

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)

/** supabase-js returns { data, error }. We throw so the UI can use try/catch. */
function unwrap({ data, error }) {
  if (error) {
    // 23505 = unique violation: the database caught a clash
    if (error.code === '23505') throw new Error(`Clash caught by the database: ${error.message}`)
    if (error.code === '23503') throw new Error('This is still used by an offering or timetable. Remove those first.')
    throw new Error(error.message)
  }
  return data
}

const RAW_TABLES = [
  'semesters', 'levels', 'rooms', 'sections', 'teachers', 'courses', 'time_slots', 'elective_blocks',
  'offerings', 'offering_sections', 'offering_teachers', 'teacher_availability', 'blocked_slots',
]

let currentProfile = null

async function fetchProfile(userId) {
  const data = unwrap(await supabase.from('profiles').select('*').eq('id', userId).single())
  currentProfile = data
  return data
}

export default {
  mode: 'supabase',

  // ------------------------------------------------------------------ auth
  auth: {
    async getSession() {
      const { data } = await supabase.auth.getSession()
      if (!data.session) return null
      return { user: data.session.user, profile: await fetchProfile(data.session.user.id) }
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw new Error(error.message)
    },
    async signUp(email, password, fullName) {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
      if (error) throw new Error(error.message)
      // when "Confirm email" is on in Supabase, there is no session until the link is clicked
      return { needsConfirmation: !data.session }
    },
    async signOut() { await supabase.auth.signOut(); currentProfile = null },
    onChange(cb) {
      const { data } = supabase.auth.onAuthStateChange(async (_event, authSession) => {
        if (!authSession) { currentProfile = null; return cb(null) }
        // defer: calling supabase inside this callback can deadlock the auth client
        setTimeout(async () => cb({ user: authSession.user, profile: await fetchProfile(authSession.user.id) }), 0)
      })
      return () => data.subscription.unsubscribe()
    },
  },

  profiles: {
    async updateMine(patch) { unwrap(await supabase.from('profiles').update(patch).eq('id', currentProfile.id)) },
    async list() { return unwrap(await supabase.from('profiles').select('*').order('created_at')) },
    async update(id, patch) { unwrap(await supabase.from('profiles').update(patch).eq('id', id)) },
  },

  // ------------------------------------------------------------------ reference data
  async loadRaw() {
    const results = await Promise.all(RAW_TABLES.map((t) => supabase.from(t).select('*')))
    const raw = {}
    RAW_TABLES.forEach((t, i) => { raw[t] = unwrap(results[i]) })
    return raw
  },

  table: {
    async insert(table, row) { return unwrap(await supabase.from(table).insert(row).select().single()) },
    async update(table, id, patch) { return unwrap(await supabase.from(table).update(patch).eq('id', id).select().single()) },
    async remove(table, id) { unwrap(await supabase.from(table).delete().eq('id', id)) },
  },

  semesters: {
    async setActive(id) { unwrap(await supabase.rpc('set_active_semester', { p_semester_id: id })) },
  },

  offerings: {
    async save(offering, sectionIds, teacherIds) {
      return unwrap(await supabase.rpc('save_offering', { p_offering: offering, p_section_ids: sectionIds, p_teacher_ids: teacherIds }))
    },
    async remove(id) { unwrap(await supabase.from('offerings').delete().eq('id', id)) },
  },

  availability: {
    async setTeacher(teacherId, slots) { unwrap(await supabase.rpc('set_teacher_availability', { p_teacher_id: teacherId, p_slots: slots })) },
  },
  blocked: {
    async set(semesterId, slots) { unwrap(await supabase.rpc('set_blocked_slots', { p_semester_id: semesterId, p_slots: slots })) },
  },

  // ------------------------------------------------------------------ timetables
  timetables: {
    async list(semesterId) {
      return unwrap(await supabase.from('timetable_drafts').select('*').eq('semester_id', semesterId).order('version', { ascending: false }))
    },
    async load(id) {
      const [draft, rows] = await Promise.all([
        supabase.from('timetable_drafts').select('*').eq('id', id).single(),
        supabase.from('timetable_view').select('*').eq('timetable_id', id).limit(5000),
      ])
      return { draft: unwrap(draft), placements: rowsToPlacements(unwrap(rows)) }
    },
    async save({ semesterId, timetableId, rows, unplaced, note }) {
      return unwrap(await supabase.rpc('save_timetable', {
        p_semester_id: semesterId, p_timetable_id: timetableId ?? null, p_rows: rows, p_unplaced: unplaced ?? [], p_note: note ?? null,
      }))
    },
    async publish(id) { unwrap(await supabase.rpc('publish_timetable', { p_timetable_id: id })) },
    async unpublish(id) { unwrap(await supabase.rpc('unpublish_timetable', { p_timetable_id: id })) },
    async remove(id) { unwrap(await supabase.from('timetable_drafts').delete().eq('id', id)) },
  },

  // ------------------------------------------------------------------ notifications
  // Rows are created by triggers and functions in the database, never from here.
  // Row Level Security limits every call to the signed-in user's own notifications.
  notifications: {
    async list({ limit, beforeId }) {
      let query = supabase.from('notifications').select('*').order('id', { ascending: false }).limit(limit)
      if (beforeId) query = query.lt('id', beforeId)
      return unwrap(await query)
    },
    async unreadCount() {
      const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false)
      unwrap({ error })
      return count ?? 0
    },
    async markRead(id) { unwrap(await supabase.from('notifications').update({ is_read: true }).eq('id', id)) },
    async markAllRead(userId) { unwrap(await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false)) },
    async remove(id) { unwrap(await supabase.from('notifications').delete().eq('id', id)) },
    async removeAll(userId) { unwrap(await supabase.from('notifications').delete().eq('user_id', userId)) },
    /** Calls cb(row) the moment a notification for this user is created (Supabase Realtime). */
    subscribe(userId, cb) {
      // A unique name per subscription: joining an already open channel again throws and takes the page down.
      const channel = supabase.channel(`notifications-${crypto.randomUUID()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (payload) => cb(payload.new))
        .subscribe()
      return () => supabase.removeChannel(channel)
    },
    /** Tells the coordinators that a "Contact advisor" email is waiting. */
    async advisorMessage(subject) { unwrap(await supabase.rpc('notify_advisor_message', { p_subject: subject })) },
  },

  // Browsers that receive web push. The Edge Function supabase/functions/send-push reads this table.
  push: {
    async save({ endpoint, keys }) {
      unwrap(await supabase.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth, p_user_agent: navigator.userAgent }))
    },
    async remove(endpoint) { unwrap(await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint)) },
  },
}
