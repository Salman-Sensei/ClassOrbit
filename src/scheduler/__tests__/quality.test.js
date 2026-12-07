import { describe, expect, it } from 'vitest'
import { longestRun, scoreTimetable } from '../index.js'

const block = (start, length, extra = {}) => ({
  sectionIds: ['A'],
  teacherIds: ['t1'],
  day: 1,
  start,
  length,
  ...extra,
})

describe('longestRun', () => {
  it('finds the longest stretch of consecutive periods', () => {
    expect(longestRun([1, 2, 3, 5])).toBe(3)
    expect(longestRun([1, 3, 5])).toBe(1)
    expect(longestRun([])).toBe(0)
  })
})

describe('scoreTimetable', () => {
  it('gives an empty timetable 100', () => {
    expect(scoreTimetable([]).score).toBe(100)
  })

  it('counts gaps for sections and teachers', () => {
    const q = scoreTimetable([block(1, 1), block(4, 1)]) // periods 1 and 4 -> 2 empty periods between
    expect(q.sectionGaps).toBe(2)
    expect(q.teacherGaps).toBe(2)
    expect(q.score).toBe(92) // 100 - 3*2 - 1*2
  })

  it('penalises a teacher run longer than 4 and a late finish', () => {
    expect(scoreTimetable([block(1, 5)]).overRun).toBe(1)
    const late = scoreTimetable([block(8, 1)])
    expect(late.lateEnds).toBe(1)
    expect(late.score).toBe(99)
  })
})