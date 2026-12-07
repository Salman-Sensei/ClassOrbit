// Clash report: an independent check of the selected timetable (scheduler/audit.js),
// plus quality, teacher load and room use, so the advisor can see problems before publishing.

import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import DraftPicker from '../../components/DraftPicker.jsx'
import { Badge, Button, Card, EmptyState, PageHeader, Stat } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { DAYS, PERIODS, dayName, findClashes, scoreTimetable } from '../../scheduler/index.js'
import { plural } from '../../lib/utils.js'

export function analyse(data, placements) {
  const clashes = findClashes(placements)
  const teacherLoad = new Map()
  const roomLoad = new Map()
  const seen = new Set()
  for (const p of placements) {
    for (const t of p.teacherIds) {
      const e = teacherLoad.get(t) ?? { periods: 0, days: new Set() }
      e.periods += p.length; e.days.add(p.day); teacherLoad.set(t, e)
    }
    const key = `${p.unitId}|${p.roomId}|${p.day}|${p.start}`
    if (!seen.has(key)) { seen.add(key); roomLoad.set(p.roomId, (roomLoad.get(p.roomId) ?? 0) + p.length) }
  }
  // offerings that are not fully on the timetable
  const incomplete = (data.input?.offerings ?? []).filter((o) => {
    const got = placements.filter((p) => p.offeringId === o.id).reduce((n, p) => n + p.length, 0)
    return got !== o.periodsPerWeek
  })
  return { clashes, teacherLoad, roomLoad, incomplete }
}

export default function Report() {
  const data = useData()
  const { draft, placements } = useDraft()
  const result = useMemo(() => (draft ? analyse(data, placements) : null), [data, draft, placements])
  const quality = useMemo(() => (draft ? scoreTimetable(placements) : null), [draft, placements])
  if (!draft) return <><PageHeader title="Clash report" /><EmptyState title="No timetable yet" action={<Link to="/app/generate"><Button>Generate one</Button></Link>}>Generate a draft to check it.</EmptyState></>

  const { clashes, teacherLoad, roomLoad, incomplete } = result
  const unplaced = draft.unplaced ?? []
  const clean = clashes.length === 0 && unplaced.length === 0 && incomplete.length === 0
  // periods a room can be used in a week: the whole grid minus the blocked periods of this semester
  const capacity = Math.max(1, DAYS.length * PERIODS.length - (data.input?.blockedSlots.length ?? 0))

  return (
    <>
      <PageHeader title="Clash report" intro="A second, independent check. It does not trust the generator or the editor: it walks every class and records who is in which room at which time." actions={<DraftPicker />} />
      <Card className={`mb-6 flex items-center gap-4 p-5 ${clean ? '' : 'border-danger/50'}`}>
        {clean ? <ShieldCheck size={32} className="text-ok" /> : <AlertTriangle size={32} className="text-danger" />}
        <div>
          <h2 className="text-xl font-semibold">{clean ? 'No clashes. Every session is placed.' : 'This timetable needs attention'}</h2>
          <p className="text-muted">{plural(clashes.length, 'clash', 'clashes')}, {plural(unplaced.length, 'unplaced session')}, {plural(incomplete.length, 'incomplete offering')}.</p>
        </div>
      </Card>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Classes on the grid" value={new Set(placements.map((p) => p.sessionId)).size} />
        <Stat label="Teachers scheduled" value={teacherLoad.size} />
        <Stat label="Rooms used" value={roomLoad.size} />
      </div>

      <h2 className="mb-3 text-lg font-semibold">Quality</h2>
      <div className="mb-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Quality score" value={`${quality.score}/100`} hint="100 minus penalties for gaps, late finishes and long teacher runs" />
        <Stat label="Section gaps" value={quality.sectionGaps} hint="free periods between a section's classes" />
        <Stat label="Teacher gaps" value={quality.teacherGaps} hint="free periods between a teacher's classes" />
        <Stat label="Late finishes" value={quality.lateEnds} hint="section-days ending in period 8 or later" />
      </div>
      <p className="mb-6 text-sm text-muted">
        {quality.busiestDay.teacherId != null && <>Busiest teacher day: {data.teacherName(quality.busiestDay.teacherId)} with {plural(quality.busiestDay.periods, 'period')} on {dayName(quality.busiestDay.day)}. </>}
        {quality.longest.length > 4 && <>Longest run without a break: {quality.longest.length} periods ({data.teacherName(quality.longest.teacherId)}, {dayName(quality.longest.day)}).</>}
      </p>

      {clashes.length > 0 && (
        <Card className="mb-6 p-5"><h2 className="mb-3 font-semibold text-danger">Clashes</h2>
          <ul className="space-y-1.5 text-sm">{clashes.map((c, i) => (
            <li key={i}>{c.kind === 'teacher' ? data.teacherName(c.id) : c.kind === 'room' ? data.roomName(c.id) : data.sectionName(c.id)} is double-booked on {dayName(c.day)}, period {c.period}.</li>
          ))}</ul></Card>
      )}
      {(unplaced.length > 0 || incomplete.length > 0) && (
        <Card className="mb-6 p-5"><h2 className="mb-3 font-semibold">Not fully scheduled</h2>
          <ul className="space-y-1.5 text-sm">
            {unplaced.map((u) => <li key={u.unitId}><b>{u.title}</b> ({u.sectionNames.join(', ')}): {u.reason}</li>)}
            {incomplete.filter((o) => !unplaced.some((u) => u.title === o.courseTitle)).map((o) => <li key={o.id}><b>{o.courseTitle}</b> has fewer periods on the grid than the {o.periodsPerWeek} it needs.</li>)}
          </ul></Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted"><tr><th className="px-4 py-2.5 font-medium">Teacher</th><th className="px-4 py-2.5 font-medium">Periods a week</th><th className="px-4 py-2.5 font-medium">Days</th></tr></thead>
          <tbody>{[...teacherLoad.entries()].sort((a, b) => b[1].periods - a[1].periods).map(([id, e]) => (
            <tr key={id} className="border-b border-line last:border-0"><td className="px-4 py-2">{data.teacherName(id)}</td><td className="px-4 py-2">{e.periods}</td><td className="px-4 py-2">{e.days.size}</td></tr>))}</tbody>
        </table></Card>
        <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted"><tr><th className="px-4 py-2.5 font-medium">Room</th><th className="px-4 py-2.5 font-medium">Periods used of {capacity}</th></tr></thead>
          <tbody>{[...roomLoad.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => (
            <tr key={id} className="border-b border-line last:border-0"><td className="px-4 py-2">{data.roomName(id)}</td>
              <td className="px-4 py-2"><div className="flex items-center gap-3"><div className="h-2 w-40 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-lagoon" style={{ width: `${Math.min(100, (n / capacity) * 100)}%` }} /></div>{n}{n > capacity * 0.9 && <Badge tone="warn">busy</Badge>}</div></td></tr>))}</tbody>
        </table></Card>
      </div>
    </>
  )
}