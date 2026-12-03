// Shared helper: rebuilds scheduler "placements" from rows shaped like the `timetable_view`
// (one row per occupied period). Used by both backends so the app sees one format.

/**
 * @param {object[]} rows  view rows: session_key, unit_key, offering_id, day, period, block_start,
 *                         block_length, is_locked, room_id, course_title, course_kind, group_label,
 *                         teacher_ids[], section_ids[]
 * @returns {object[]} placements for loadState() and the timetable grid
 */
export function rowsToPlacements(rows) {
  const bySession = new Map()
  for (const row of rows) {
    const current = bySession.get(row.session_key)
    if (!current) {
      bySession.set(row.session_key, {
        sessionId: row.session_key,
        unitId: row.unit_key,
        offeringId: row.offering_id,
        courseTitle: row.course_title,
        kind: row.course_kind,
        groupLabel: row.group_label ?? null,
        day: row.day,
        start: row.period,
        length: row.block_length,
        roomId: row.room_id,
        teacherIds: [...(row.teacher_ids ?? [])],
        sectionIds: [...(row.section_ids ?? [])],
        locked: Boolean(row.is_locked),
      })
    } else {
      current.start = Math.min(current.start, row.period)
    }
  }
  return [...bySession.values()].sort((a, b) => a.day - b.day || a.start - b.start)
}
