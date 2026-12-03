// Generate: runs the scheduler (src/scheduler) in the browser and saves the result as a new draft.
// The save goes through api.timetables.save, which in Supabase is the atomic SQL function save_timetable().

import { Cog, Lock, MousePointerClick, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/index.js'
import DraftPicker, { statusBadge } from '../../components/DraftPicker.jsx'
import { Button, Card, PageHeader, Stat, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { buildSessions, expandToPeriodRows, generateTimetable } from '../../scheduler/index.js'
import { errorMessage, plural } from '../../lib/utils.js'

export default function Generate() {
  const data = useData()
  const drafts = useDraft()
  const toast = useToast()
  const navigate = useNavigate()
  const [keepLocks, setKeepLocks] = useState(true)
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null)

  const input = data.input
  const unitCount = input ? buildSessions(input.offerings).units.length : 0
  const lockedCount = drafts.placements.filter((p) => p.locked).length

  const run = async () => {
    setRunning(true)
    setResult(null)
    // let the button paint before the (short) computation blocks the page
    await new Promise((r) => setTimeout(r, 30))
    try {
      const lockedPlacements = keepLocks && drafts.draft
        ? [...new Map(drafts.placements.filter((p) => p.locked).map((p) => [p.unitId, p])).values()].map((p) => ({
            unitId: p.unitId, day: p.day, start: p.start,
            roomBySession: Object.fromEntries(drafts.placements.filter((q) => q.unitId === p.unitId).map((q) => [q.sessionId, q.roomId])),
          }))
        : []
      const out = generateTimetable({ ...input, lockedPlacements })
      const id = await api.timetables.save({
        semesterId: data.semesterId, timetableId: null,
        rows: expandToPeriodRows(out.placements), unplaced: out.unplaced,
        note: `Generated ${new Date().toLocaleString()}`,
      })
      await drafts.reloadList(id)
      setResult(out)
      toast.success(out.unplaced.length ? `Generated with ${plural(out.unplaced.length, 'session')} left over` : 'Generated a complete, clash-free timetable')
    } catch (e) { toast.error(errorMessage(e)) } finally { setRunning(false) }
  }

  return (
    <>
      <PageHeader title="Generate" intro={`Build a new draft for ${data.semester?.name} from the offerings, rooms, availability and blocked periods. Every run makes a new version, so nothing is overwritten.`}
        actions={<DraftPicker />} />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Offerings" value={input?.offerings.length ?? 0} />
        <Stat label="Units to place" value={unitCount} hint="a combined or parallel class is one unit" />
        <Stat label="Rooms" value={input?.rooms.length ?? 0} />
        <Stat label="Sections" value={input?.sections.length ?? 0} />
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-4">
          <Button icon={Cog} loading={running} onClick={run} disabled={!input?.offerings.length}>{running ? 'Generating' : 'Generate timetable'}</Button>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={keepLocks} onChange={(e) => setKeepLocks(e.target.checked)} className="accent-[var(--accent)]" />
            <Lock size={14} /> Keep locked sessions from the selected version ({lockedCount} locked)
          </label>
        </div>
        {!input?.offerings.length && <p className="mt-3 text-sm text-danger">This semester has no offerings yet. Add them first.</p>}
      </Card>

      {result && (
        <Card className="mt-6 p-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold"><Sparkles size={18} className="text-accent" /> Result</h2>
          <p className="mt-1 text-muted">
            Placed {result.stats.placedUnits} of {result.stats.totalUnits} units in {result.stats.ms} ms
            {result.stats.bumps > 0 && `, moving ${plural(result.stats.bumps, 'earlier class', 'earlier classes')} to make room`}.
          </p>
          {result.unplaced.length > 0 ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-medium text-danger">{plural(result.unplaced.length, 'session')} could not be placed:</p>
              {result.unplaced.map((u) => (
                <div key={u.unitId} className="rounded-lg border border-line bg-raised p-3 text-sm">
                  <b>{u.title}</b> <span className="text-muted">({u.sectionNames.join(', ')}, {plural(u.length, 'period')})</span>
                  <p className="mt-1 text-muted">{u.reason}</p>
                </div>
              ))}
              <p className="text-sm text-muted">Place them by hand in the editor. It shows which slots are free and why the others are not.</p>
            </div>
          ) : <p className="mt-3 text-ok">Every session is placed. Check the clash report, then publish.</p>}
          <div className="mt-4"><Button variant="outline" icon={MousePointerClick} onClick={() => navigate('/app/editor')}>Open in editor</Button></div>
        </Card>
      )}

      <h2 className="mb-3 mt-8 text-lg font-semibold">Versions for {data.semester?.name}</h2>
      <Card className="divide-y divide-line">
        {drafts.list.length === 0 && <p className="p-4 text-muted">No versions yet.</p>}
        {drafts.list.map((t) => (
          <button key={t.id} onClick={() => drafts.setDraftId(t.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-raised/60">
            <span className="font-medium">Version {t.version}</span> {statusBadge(t.status)}
            <span className="text-sm text-muted">{t.note}</span>
            {t.unplaced?.length > 0 && <span className="ml-auto text-sm text-danger">{plural(t.unplaced.length, 'session')} unplaced</span>}
            {t.id === drafts.draftId && <span className="ml-auto text-xs text-accent-text">selected</span>}
          </button>
        ))}
      </Card>
    </>
  )
}
