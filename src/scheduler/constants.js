// Shared constants for the scheduler. Plain JavaScript, no React, no Supabase.

/** Working days. 1 = Monday ... 5 = Friday. */
export const DAYS = [1, 2, 3, 4, 5]
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
export const DAY_SHORT = ['Mo', 'Tu', 'We', 'Th', 'Fr']

/** The nine one-hour periods of the day. */
export const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
export const PERIOD_LABELS = {
  1: '8:30 - 9:30',
  2: '9:30 - 10:30',
  3: '10:30 - 11:30',
  4: '11:30 - 12:30',
  5: '12:30 - 13:30',
  6: '13:30 - 14:30',
  7: '14:30 - 15:30',
  8: '15:30 - 16:30',
  9: '16:30 - 17:30',
}

/** In the department's current timetables every lab is 3 consecutive periods. */
export const DEFAULT_LAB_LENGTH = 3

export const dayName = (day) => DAY_NAMES[day - 1] ?? `day ${day}`

/** [3, 4, 5] for rangeInclusive(3, 5). */
export function rangeInclusive(from, to) {
  const out = []
  for (let n = from; n <= to; n++) out.push(n)
  return out
}

/**
 * Reason codes. A "reason" explains why a block cannot go into a slot.
 * The editor shows them in tooltips and the Unallocated report summarises them.
 */
export const REASON = {
  OUT_OF_RANGE: 'OUT_OF_RANGE', // block would run past the end of the day
  BLOCKED: 'BLOCKED', // the period is blocked (e.g. prayer break)
  SECTION_BUSY: 'SECTION_BUSY', // the section already has a class
  TEACHER_BUSY: 'TEACHER_BUSY', // the teacher is already teaching
  TEACHER_UNAVAILABLE: 'TEACHER_UNAVAILABLE', // the teacher marked this period as unavailable
  NO_ROOM_KIND: 'NO_ROOM_KIND', // there is no room of the needed kind at all
  NO_ROOM_CAPACITY: 'NO_ROOM_CAPACITY', // no room of that kind is big enough
  NO_ROOM_FREE: 'NO_ROOM_FREE', // suitable rooms exist but all are taken
}
