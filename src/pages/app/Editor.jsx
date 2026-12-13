// Draft editor: click a class, green slots show where it may go, click a green slot to move it.
// No drag and drop. Every rule check comes from the scheduler (scheduler/editing.js), the same
// code the generator uses, so a manual edit can never create a clash.
// Changes are saved automatically a moment after the last edit, and once more when you leave the page.
// Undo / redo: Ctrl+Z, Ctrl+Y (or Ctrl+Shift+Z). Esc deselects.

import { AlertTriangle, CheckCircle2, Gauge, Lock, LockOpen, MousePointerClick, Redo2, SkipForward, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/index.js'
import DraftPicker, { statusBadge } from '../../components/DraftPicker.jsx'
import TimetableGrid, { makeDescriber } from '../../components/timetable/TimetableGrid.jsx'
import ViewPicker, { filterPlacements, useViewOptions } from '../../components/timetable/ViewPicker.jsx'
import { Badge, Button, Card, EmptyState, PageHeader, Spinner, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import {
  checkUnitAt, dayName, expandToPeriodRows, findClashes, getMoveTargets, loadState, moveUnit,
  placeUnallocated, scoreTimetable, setLocked, shiftUnitToNextSlot,
} from '../../scheduler/index.js'
import { errorMessage, plural } from '../../lib/utils.js'

const MAX_HISTORY = 50

export default function Editor() {
  const data = useData()
  const { draft, placements, busy } = useDraft()
  if (busy && !draft) return <Spinner />
  if (!draft) {
    return (
      <>
        <PageHeader title="Edit draft" />
        <EmptyState icon={MousePointerClick} title="No timetable to edit" action={<Link to="/app/generate"><Button>Generate one</Button></Link>}>Generate a draft first, then adjust it here.</EmptyState>
      </>
    )
  }
  // key = remount with fresh state whenever another version is opened
  return <EditorBody key={draft.id} data={data} draft={draft} initial={placements} />
}

function EditorBody({ data, draft, initial }) {
  const toast = useToast()
  const readOnly = draft.status !== 'draft'
  const options = useViewOptions()
  const [view, setView] = useState({ type: 'section', id: options.section[0]?.id ?? null })

  // The scheduler state is a mutable object. It lives in a ref (so undo can swap it for a rebuilt one
  // and the autosave timer always sees the newest one); `tick` tells React that something changed.
  const engineRef = useRef(null)
  if (engineRef.current === null) engineRef.current = loadState(data.input, initial)
  const engine = engineRef.current
  const [tick, setTick] = useState(0)
  const [unplaced, setUnplaced] = useState(draft.unplaced ?? [])
  const [selected, setSelected] = useState(null) // { kind: 'placed' | 'unplaced', unitId }
  const [saveState, setSaveState] = useState('saved') // saved | dirty | saving | error

  // never lose work silently: the browser asks before the tab closes while a save is pending
  useEffect(() => {
    if (saveState !== 'dirty' && saveState !== 'saving') return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saveState])
  const timer = useRef(null)
  // latest.rev counts edits, so a slow save can never mark newer edits as saved.
  const latest = useRef({ unplaced, dirty: false, rev: 0 })
  const history = useRef({ past: [], future: [] })

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const placementsNow = useMemo(() => engineRef.current.state.toPlacementList(), [tick])
  const clashes = useMemo(() => findClashes(placementsNow), [placementsNow])
  const quality = useMemo(() => scoreTimetable(placementsNow), [placementsNow])
  const describe = makeDescriber(data, { sections: view.type !== 'section' })

  // ---- targets for the selected class
  const targets = useMemo(() => {
    if (!selected || readOnly) return null
    const map = new Map()
    const found = selected.kind === 'placed'
      ? getMoveTargets(engine.state, selected.unitId)
      : (() => {
          const unit = engine.unitsById.get(selected.unitId)
          const out = []
          for (const day of engine.state.days) for (let start = engine.state.firstPeriod; start <= engine.state.lastPeriod; start++) {
            const { ok, reasons } = checkUnitAt(engine.state, unit, day, start)
            out.push({ day, start, ok, reasons })
          }
          return out
        })()
    for (const t of found) map.set(`${t.day}|${t.start}`, t)
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, readOnly, tick, engine])

  const selectedUnit = selected ? engine.unitsById.get(selected.unitId) : null
  const selectedPlacement = selected?.kind === 'placed' ? placementsNow.find((p) => p.unitId === selected.unitId) : null

  // ---- saving
  const persist = (nextUnplaced) => api.timetables.save({
    semesterId: draft.semester_id, timetableId: draft.id,
    rows: expandToPeriodRows(engineRef.current.state.toPlacementList()), unplaced: nextUnplaced,
  })
  const save = async (nextUnplaced = latest.current.unplaced) => {
    const rev = latest.current.rev
    setSaveState('saving')
    try {
      await persist(nextUnplaced)
      if (latest.current.rev === rev) { latest.current.dirty = false; setSaveState('saved') }
    } catch (e) { setSaveState('error'); toast.error(errorMessage(e)) }
  }
  const touch = (nextUnplaced = latest.current.unplaced) => {
    latest.current = { unplaced: nextUnplaced, dirty: true, rev: latest.current.rev + 1 }
    setSaveState('dirty'); setTick((n) => n + 1)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => save(latest.current.unplaced), 900)
  }
  // Leaving the page with an unsaved edit: save it instead of losing it.
  useEffect(() => () => {
    clearTimeout(timer.current)
    if (latest.current.dirty) persist(latest.current.unplaced).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- undo / redo: a snapshot is the full placement list plus the unplaced list
  const snapshot = () => ({ placements: engineRef.current.state.toPlacementList(), unplaced: latest.current.unplaced })
  const commit = (before) => {
    const h = history.current
    h.past.push(before)
    if (h.past.length > MAX_HISTORY) h.past.shift()
    h.future = []
  }
  const restore = (snap) => {
    engineRef.current = loadState(data.input, snap.placements)
    setUnplaced(snap.unplaced); setSelected(null); touch(snap.unplaced)
  }
  const undo = () => {
    const h = history.current
    if (readOnly || !h.past.length) return
    h.future.push(snapshot())
    restore(h.past.pop())
    toast.info('Undone')
  }
  const redo = () => {
    const h = history.current
    if (readOnly || !h.future.length) return
    h.past.push(snapshot())
    restore(h.future.pop())
    toast.info('Redone')
  }

  // keyboard shortcuts (the ref always points at the newest handlers)
  const keys = useRef({})
  keys.current = { undo, redo, clear: () => setSelected(null) }
  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (k === 'escape') keys.current.clear()
      else if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); keys.current.undo() }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); keys.current.redo() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ---- edits (each one remembers the "before" state, and only keeps it if the edit worked)
  const onCellClick = (day, start) => {
    if (!selected) return
    const before = snapshot()
    if (selected.kind === 'placed') {
      const r = moveUnit(engine.state, selected.unitId, day, start)
      if (!r.ok) return toast.error(r.reasons[0].message)
      commit(before)
      toast.success(`Moved to ${dayName(day)}, period ${start}`)
      setSelected(null); touch()
    } else {
      const unit = engine.unitsById.get(selected.unitId)
      const r = placeUnallocated(engine.state, unit, day, start)
      if (!r.ok) return toast.error(r.reasons[0].message)
      commit(before)
      const rest = unplaced.filter((u) => u.unitId !== selected.unitId)
      setUnplaced(rest); setSelected(null); touch(rest)
      toast.success(`Placed on ${dayName(day)}, period ${start}`)
    }
  }

  const toggleLock = () => {
    const before = snapshot()
    setLocked(engine.state, selected.unitId, !selectedPlacement.locked)
    commit(before); touch()
  }

  const shiftNext = () => {
    const before = snapshot()
    const r = shiftUnitToNextSlot(engine.state, selected.unitId)
    if (!r.ok) return toast.error(r.reasons[0].message)
    commit(before)
    toast.success(`Shifted to ${dayName(r.day)}, period ${r.start}`)
    setSelected(null); touch()
  }

  const selectPlaced = (p) => {
    if (readOnly) return
    setSelected((s) => (s?.kind === 'placed' && s.unitId === p.unitId ? null : { kind: 'placed', unitId: p.unitId }))
  }
  const selectUnplaced = (u) => {
    const unit = engine.unitsById.get(u.unitId)
    if (unit) setView({ type: 'section', id: unit.sectionIds[0] })
    setSelected({ kind: 'unplaced', unitId: u.unitId })
  }

  const visible = filterPlacements(placementsNow, view)
  const okCount = targets ? [...targets.values()].filter((t) => t.ok).length : 0
  const { past, future } = history.current

  return (
    <>
      <PageHeader title="Edit draft" intro="Click a class, then a green slot. Ctrl+Z undoes, Esc deselects."
        actions={<>
          <DraftPicker />
          <Button size="sm" variant="outline" icon={Undo2} onClick={undo} disabled={readOnly || past.length === 0}>Undo</Button>
          <Button size="sm" variant="outline" icon={Redo2} onClick={redo} disabled={readOnly || future.length === 0}>Redo</Button>
          <SaveBadge state={saveState} onRetry={() => save()} />
        </>} />
      {readOnly && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-line-strong bg-raised px-4 py-3 text-sm">
          <Lock size={16} /> This version is {statusBadge(draft.status)} and cannot be changed. Generate a new version to edit again.
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3"><ViewPicker value={view} onChange={(v) => { setView(v); setSelected(null) }} />
        {selected && <span className="text-sm text-muted">{targets && `${okCount} valid ${okCount === 1 ? 'start' : 'starts'}`}</span>}
      </div>

      <div className="grid gap-6 2xl:grid-cols-[1fr_20rem]">
        <TimetableGrid placements={visible} describe={describe} selectedUnitId={selected?.unitId} onSelect={readOnly ? undefined : selectPlaced}
          targets={targets} onCellClick={onCellClick} />

        <aside className="space-y-4">
          {selectedUnit && (
            <Card className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div><h2 className="font-semibold leading-tight">{selectedUnit.title}</h2>
                  <p className="mt-1 text-sm text-muted">{selectedUnit.sectionIds.map(data.sectionShort).join(', ')} · {selectedUnit.length} {selectedUnit.length === 1 ? 'period' : 'periods'}</p></div>
                <button aria-label="Deselect" onClick={() => setSelected(null)} className="text-muted hover:text-ink"><X size={16} /></button>
              </div>
              {selectedPlacement && (
                <>
                  <p className="mt-2 text-sm">{dayName(selectedPlacement.day)}, period {selectedPlacement.start}–{selectedPlacement.start + selectedPlacement.length - 1} · {data.roomName(selectedPlacement.roomId)}</p>
                  <p className="text-sm text-muted">{selectedPlacement.teacherIds.map(data.teacherName).join(' / ') || 'No teacher'}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" icon={selectedPlacement.locked ? LockOpen : Lock} onClick={toggleLock}>{selectedPlacement.locked ? 'Unlock' : 'Lock in place'}</Button>
                    <Button size="sm" variant="outline" icon={SkipForward} onClick={shiftNext}>Shift to next slot</Button>
                  </div>
                </>
              )}
              <p className="mt-3 text-xs text-faint">Green = allowed. Hover a red slot to see what blocks it.</p>
            </Card>
          )}

          <Card className="p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              <Gauge size={16} className="text-muted" /> Quality
              <Badge tone={quality.score >= 80 ? 'ok' : 'warn'}>{quality.score}/100</Badge>
            </h2>
            <ul className="mt-3 space-y-1 text-sm text-muted">
              <li className={clashes.length ? 'text-danger' : 'text-ok'}>{clashes.length ? `${plural(clashes.length, 'clash', 'clashes')} found` : 'No clashes (live check)'}</li>
              <li>{plural(quality.sectionGaps, 'free period')} between classes for sections</li>
              <li>{plural(quality.teacherGaps, 'free period')} between classes for teachers</li>
              <li>{plural(quality.lateEnds, 'section-day')} ending in period 8 or later</li>
              {quality.longest.length > 4 && (
                <li>Longest teacher run: {quality.longest.length} periods in a row ({data.teacherName(quality.longest.teacherId)}, {dayName(quality.longest.day)})</li>
              )}
            </ul>
          </Card>

          <Card className="p-4">
            <h2 className="flex items-center gap-2 font-semibold">
              {unplaced.length ? <AlertTriangle size={16} className="text-danger" /> : <CheckCircle2 size={16} className="text-ok" />} Unallocated sessions
              <Badge tone={unplaced.length ? 'danger' : 'ok'}>{unplaced.length}</Badge>
            </h2>
            {unplaced.length === 0 ? <p className="mt-2 text-sm text-muted">Everything is on the timetable.</p> : (
              <ul className="mt-3 space-y-2">
                {unplaced.map((u) => (
                  <li key={u.unitId}>
                    <button onClick={() => !readOnly && selectUnplaced(u)} data-on={selected?.unitId === u.unitId}
                      className="w-full rounded-lg border border-line bg-raised p-2.5 text-left text-sm transition hover:border-accent data-[on=true]:border-accent">
                      <b>{u.title}</b> <span className="text-muted">{u.sectionNames.join(', ')}</span>
                      <span className="mt-0.5 block text-xs text-muted">{u.reason}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  )
}

function SaveBadge({ state, onRetry }) {
  if (state === 'error') return <Button size="sm" variant="danger" onClick={onRetry}>Not saved. Retry</Button>
  const text = { saved: 'All changes saved', dirty: 'Unsaved changes', saving: 'Saving' }[state]
  return <Badge tone={state === 'saved' ? 'ok' : 'warn'}>{text}</Badge>
}