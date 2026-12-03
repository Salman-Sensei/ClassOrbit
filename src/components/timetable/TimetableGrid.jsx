// The weekly grid: Monday to Friday by nine periods, drawn like the department's printed timetables.
// It only draws. Which slots are valid is decided by the scheduler (see scheduler/editing.js).

import { Lock } from 'lucide-react'
import { DAY_NAMES, PERIOD_LABELS, PERIODS } from '../../scheduler/index.js'
import { courseHue } from '../../lib/utils.js'

/**
 * @param {object[]} placements
 * @param {(p: object) => {title: string, lines: string[]}} describe  what to print inside a block
 * @param {string|null} selectedUnitId
 * @param {(p: object) => void} [onSelect]  makes blocks clickable
 * @param {Map<string, {ok: boolean, reasons: object[]}>} [targets]  key "day|period" while moving a class
 * @param {(day: number, period: number) => void} [onCellClick]
 */
export default function TimetableGrid({ placements, describe, selectedUnitId, onSelect, targets, onCellClick, rowHeight }) {
  // blocks that start at the same slot (parallel elective groups) share one cell and stack
  const stacks = new Map()
  for (const p of placements) {
    const key = `${p.day}|${p.start}|${p.length}`
    if (!stacks.has(key)) stacks.set(key, [])
    stacks.get(key).push(p)
  }

  return (
    <div className="overflow-x-auto pb-2">
      <div className="tt" style={rowHeight ? { '--row': rowHeight } : undefined} role="grid" aria-label="Weekly timetable">
        <div className="tt-head" style={{ gridColumn: 1, gridRow: 1 }} />
        {DAY_NAMES.map((name, i) => (
          <div key={name} className="tt-head" style={{ gridColumn: i + 2, gridRow: 1 }}>{name}</div>
        ))}

        {PERIODS.map((period) => (
          <div key={period} className="tt-time" style={{ gridColumn: 1, gridRow: period + 1 }}>
            <b>{period}</b>
            <span>{PERIOD_LABELS[period].split(' - ')[0]}</span>
          </div>
        ))}

        {DAY_NAMES.flatMap((_, d) => PERIODS.map((period) => {
          const day = d + 1
          const target = targets?.get(`${day}|${period}`)
          const state = target ? (target.ok ? 'ok' : 'no') : undefined
          const clickable = target?.ok && onCellClick
          return (
            <div
              key={`${day}-${period}`}
              className="tt-cell"
              style={{ gridColumn: day + 1, gridRow: period + 1 }}
              data-target={state}
              title={target && !target.ok ? target.reasons[0]?.message : target?.ok ? 'Move here' : undefined}
              role={clickable ? 'button' : 'gridcell'}
              tabIndex={clickable ? 0 : undefined}
              onClick={clickable ? () => onCellClick(day, period) : undefined}
              onKeyDown={clickable ? (e) => (e.key === 'Enter' || e.key === ' ') && onCellClick(day, period) : undefined}
            />
          )
        }))}

        {[...stacks.entries()].map(([key, group]) => {
          const [day, start, length] = key.split('|').map(Number)
          return (
            <div key={key} className="tt-stack" style={{ gridColumn: day + 1, gridRow: `${start + 1} / span ${length}`, pointerEvents: 'none' }}>
              {group.map((p) => {
                const info = describe(p)
                const Tag = onSelect ? 'button' : 'div'
                return (
                  <Tag
                    key={p.sessionId}
                    type={onSelect ? 'button' : undefined}
                    className="tt-block"
                    style={{ '--h': courseHue(p.courseTitle), pointerEvents: targets && p.unitId === selectedUnitId ? 'none' : 'auto' }} /* the class being moved lets clicks through to the slots under it */
                    data-selected={p.unitId === selectedUnitId}
                    data-locked={p.locked}
                    data-clickable={Boolean(onSelect)}
                    onClick={onSelect ? () => onSelect(p) : undefined}
                  >
                    <span className="t">
                      {p.locked && <Lock size={11} className="mr-1 inline -translate-y-px text-lagoon" aria-label="Locked" />}
                      {info.title}
                    </span>
                    {info.lines.map((line, i) => <span key={i} className="m">{line}</span>)}
                  </Tag>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** What each block says: course, then teachers / room / sections depending on the view. */
export function makeDescriber(data, { sections = false, teachers = true, room = true } = {}) {
  return (p) => {
    const lines = []
    if (teachers && p.teacherIds.length) lines.push(p.teacherIds.map((id) => data.teacherName(id).replace(/^(Engr|Dr|Sir|Ms)\s/, '')).join(' / '))
    if (room) lines.push(data.roomName(p.roomId))
    if (sections) lines.push(p.sectionIds.map(data.sectionShort).join(', '))
    return { title: p.groupLabel ? `${p.courseTitle} (${p.groupLabel})` : p.courseTitle, lines }
  }
}
