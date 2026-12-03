import { describe, expect, it } from 'vitest'
import { findClashes, generateTimetable } from '../../scheduler/index.js'
import { buildSchedulerInput } from '../mapInput.js'
import { buildRawDataset } from '../seedDataset.js'

describe('real BSE Fall 2026 data', () => {
  const raw = buildRawDataset()
  const input = buildSchedulerInput(raw, 1)

  it('covers the 12 sections of levels 1, 3, 5, 7 only', () => {
    expect(input.sections).toHaveLength(12)
    expect(input.sections.map((s) => s.name)).not.toContain('BSE 2A')
  })

  it('generates a complete, clash-free timetable', () => {
    const { placements, unplaced, stats } = generateTimetable(input)
    if (unplaced.length) console.log(unplaced.map((u) => `${u.title} (${u.sectionNames}) ${u.reason}`).join('\n'))
    console.log('stats', stats)
    expect(findClashes(placements)).toEqual([])
    expect(unplaced).toEqual([])
    expect(stats.ms).toBeLessThan(5000)
  })
})
