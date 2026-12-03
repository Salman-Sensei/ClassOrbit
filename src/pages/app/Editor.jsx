// Draft editor: click a class, green slots show where it may go, click a green slot to move it.
// No drag and drop. Every rule check comes from the scheduler (scheduler/editing.js), the same
// code the generator uses, so a manual edit can never create a clash.
// Changes are saved automatically a moment after the last edit.

import { AlertTriangle, CheckCircle2, Lock, LockOpen, MousePointerClick, SkipForward, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/index.js'
import DraftPicker, { statusBadge } from '../../components/DraftPicker.jsx'
import TimetableGrid, { makeDescriber } from '../../components/timetable/TimetableGrid.jsx'
import ViewPicker, { filterPlacements, useViewOptions } from '../../components/timetable/ViewPicker.jsx'
import { Badge, Button, Card, EmptyState, PageHeader, Spinner, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { checkUnitAt, dayName, expandToPeriodRows, getMoveTargets, loadState, moveUnit, placeUnallocated, setLocked, shiftUnitToNextSlot } from '../../scheduler/index.js'
import { errorMessage } from '../../lib/utils.js'

export default function Editor() {
  const data = useData()
  const { draft, placements, busy, list, reloadList } = useDraft()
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
  return <EditorBody key={draft.id} data={data} draft={draft} initial={placements} list={list} reloadList={reloadList} />
}

function EditorBody({ data, draft, initial, reloadList }) {
  const toast = useToast()
  const readOnly = draft.status !== 'draft'
  const options = useViewOptions()
  const [view, setView] = useState({ type: 'section', id: options.section[0]?.id ?? null })

  // The scheduler state is a mutable object; `tick` tells React it changed.
  const engine = useMemo(() => loadState(data.input, initial), [data.input, initial])
  const [, setTick] = useState(0)
  const bump = () => setTick((n) => n + 1)
  const [unplaced, setUnplaced] = useState(draft.unplaced ?? [])
  const [selected, setSelected] = useState(null) // { kind: 'placed' | 'unplaced', unitId }
  const [saveState, setSaveState] = useState('saved') // saved | dirty | saving | error
  const timer = useRef(null)

  const placementsNow = engine.state.toPlacementList()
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
  }, [selected, readOnly, placementsNow.length, saveState, engine])

  const selectedUnit = selected ? engine.unitsById.get(selected.unitId) : null
  const selectedPlacement = selected?.kind === 'placed' ? placementsNow.find((p) => p.unitId === selected.unitId) : null

  // ---- saving
  const save = async (nextUnplaced) => {
    setSaveState('saving')
    try {
      await api.timetables.save({ semesterId: draft.semester_id, timetableId: draft.id, rows: expandToPeriodRows(engine.state.toPlacementList()), unplaced: nextUnplaced })
      setSaveState('saved')
    } catch (e) { setSaveState('error'); toast.error(errorMessage(e)) }
  }
  const touch = (nextUnplaced = unplaced) => {
    setSaveState('dirty'); bump()
    clearTimeout(timer.current)
    timer.current = setTimeout(() => save(nextUnplaced), 900)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const onCellClick = (day, start) => {
    if (!selected) return
    if (selected.kind === 'placed') {
      const r = moveUnit(engine.state, selected.unitId, day, start)
      if (!r.ok) return toast.error(r.reasons[0].message)
      toast.success(`Moved to ${dayName(day)}, period ${start}`)
      setSelected(null); touch()
    } else {
      const unit = engine.unitsById.get(selected.unitId)
      const r = placeUnallocated(engine.state, unit, day, start)
      if (!r.ok) return toast.error(r.reasons[0].message)
      const rest = unplaced.filter((u) => u.unitId !== selected.unitId)
      setUnplaced(rest); setSelected(null); touch(rest)
      toast.success(`Placed on ${dayName(day)}, period ${start}`)
    }
  }

  const toggleLock = () => { setLocked(engine.state, selected.unitId, !selectedPlacement.locked); touch() }

  const shiftNext = () => {
    const r = shiftUnitToNextSlot(engine.state, selected.unitId)
    if (!r.ok) return toast.error(r.reasons[0].message)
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

  return (
    <>
      <PageHeader title="Edit draft" intro="Click a class, then click a green slot. Red slots show the reason when you hover them. Lock a class to keep it in place when you generate again."
        actions={<><DraftPicker /><SaveBadge state={saveState} onRetry={() => save()} /></>} />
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
