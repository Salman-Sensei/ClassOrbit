// Explains WHY a unit could not be placed, in plain language, for the
// "Unallocated Sessions" report.
//
// Method: try every possible slot, collect every reason each slot was rejected,
// count them, and report the most common ones.

import { REASON } from './constants.js'
import { checkUnitAt } from './constraints.js'

/** A short, period-independent sentence for a reason. */
function describe(reason, state) {
  const who = reason.subjectKind === 'Q' ? '' : state.labelOf(reason.subjectKind, reason.subjectId)
  switch (reason.code) {
    case REASON.TEACHER_BUSY:
      return `${who} is already teaching in the other slots`
    case REASON.TEACHER_UNAVAILABLE:
      return `${who} is not available in these slots`
    case REASON.SECTION_BUSY:
      return `${who} already has classes in these slots`
    case REASON.BLOCKED:
      return 'these periods are blocked'
    case REASON.OUT_OF_RANGE:
      return 'the block does not fit in the day'
    default:
      // Room problems already carry a full sentence.
      return reason.message
  }
}

/**
 * @returns {{ summary: string, details: {text: string, slots: number}[], slotsTried: number }}
 */
export function explainFailure(state, unit) {
  const tally = new Map() // reason key -> { text, slots }
  let slotsTried = 0

  for (const day of state.days) {
    for (let start = state.firstPeriod; start <= state.lastPeriod; start++) {
      slotsTried++
      const { reasons } = checkUnitAt(state, unit, day, start, { collectAll: true })
      for (const reason of reasons) {
        const key = `${reason.code}|${reason.subjectKind}|${reason.subjectId}`
        if (!tally.has(key)) tally.set(key, { text: describe(reason, state), slots: 0 })
        tally.get(key).slots++
      }
    }
  }

  const details = [...tally.values()].sort((a, b) => b.slots - a.slots)
  const top = details.slice(0, 3).map((d) => `${d.text} (${d.slots} of ${slotsTried} slots)`)
  const summary =
    top.length > 0
      ? `No free ${unit.length}-period slot. Main blockers: ${top.join('; ')}.`
      : `No free ${unit.length}-period slot was found.`
  return { summary, details, slotsTried }
}
