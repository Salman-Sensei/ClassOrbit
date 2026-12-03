// Two small editors that use the same "tap a cell" grid:
//   Teacher availability: periods the teacher can teach (everything is free until you restrict it).
//   Blocked periods: periods nobody teaches in this semester (for example a prayer break).

import { Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { Button, Card, Field, PageHeader, Select, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { DAY_NAMES, PERIOD_LABELS, PERIODS } from '../../scheduler/index.js'
import { cn, errorMessage } from '../../lib/utils.js'

function CellGrid({ selected, onToggle, tone }) {
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-xs">
        <thead><tr><th />{DAY_NAMES.map((d) => <th key={d} className="px-2 pb-1 font-medium text-muted">{d.slice(0, 3)}</th>)}</tr></thead>
        <tbody>
          {PERIODS.map((p) => (
            <tr key={p}>
              <th className="pr-2 text-right font-normal text-muted">{p} <span className="text-faint">{PERIOD_LABELS[p].split(' - ')[0]}</span></th>
              {DAY_NAMES.map((_, i) => {
                const on = selected.has(`${i + 1}|${p}`)
                return (
                  <td key={i}>
                    <button type="button" aria-pressed={on} aria-label={`${DAY_NAMES[i]} period ${p}`} onClick={() => onToggle(i + 1, p)}
                      className={cn('h-8 w-16 rounded-md border transition', on ? (tone === 'danger' ? 'border-danger bg-danger/20' : 'border-ok bg-ok/20') : 'border-line bg-raised hover:border-line-strong')} />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const toggleIn = (set, day, period) => { const n = new Set(set); const k = `${day}|${period}`; n.has(k) ? n.delete(k) : n.add(k); return n }
const parse = (set) => [...set].map((k) => { const [day, period] = k.split('|').map(Number); return { day, period } })

export default function Availability() {
  const data = useData()
  const toast = useToast()
  const teachers = [...data.raw.teachers].sort((a, b) => a.name.localeCompare(b.name))
  const [teacherId, setTeacherId] = useState(teachers[0]?.id)
  const [free, setFree] = useState(new Set())
  const [blocked, setBlocked] = useState(new Set())
  const [saving, setSaving] = useState('')

  const rows = data.raw.teacher_availability.filter((a) => a.teacher_id === teacherId)
  useEffect(() => {
    // no rows = free all week; show that as "everything on"
    setFree(rows.length ? new Set(rows.map((a) => `${a.day}|${a.period}`)) : new Set(PERIODS.flatMap((p) => [1, 2, 3, 4, 5].map((d) => `${d}|${p}`))))
  }, [teacherId, data.raw]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setBlocked(new Set(data.raw.blocked_slots.filter((b) => b.semester_id === data.semesterId).map((b) => `${b.day}|${b.period}`))) }, [data.raw, data.semesterId])

  const saveTeacher = async () => {
    setSaving('t')
    try {
      const all = free.size === 45
      await api.availability.setTeacher(teacherId, all ? [] : parse(free))
      await data.refresh(); toast.success(all ? 'Free all week: no limits saved' : 'Availability saved')
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving('') }
  }
  const saveBlocked = async () => {
    setSaving('b')
    try { await api.blocked.set(data.semesterId, parse(blocked)); await data.refresh(); toast.success('Blocked periods saved') } catch (e) { toast.error(errorMessage(e)) } finally { setSaving('') }
  }

  return (
    <>
      <PageHeader title="Availability" intro="Green periods are when a teacher can teach. A teacher with every period green has no limits. Changes apply the next time you generate." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Teacher availability</h2>
          <div className="mb-4 max-w-xs"><Field label="Teacher">{(id) => <Select id={id} value={teacherId} onChange={(e) => setTeacherId(Number(e.target.value))}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}</Field></div>
          <CellGrid selected={free} onToggle={(d, p) => setFree((s) => toggleIn(s, d, p))} tone="ok" />
          <div className="mt-4 flex gap-2">
            <Button icon={Save} loading={saving === 't'} onClick={saveTeacher}>Save availability</Button>
            <Button variant="ghost" onClick={() => setFree(new Set(PERIODS.flatMap((p) => [1, 2, 3, 4, 5].map((d) => `${d}|${p}`))))}>Free all week</Button>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="mb-1 text-lg font-semibold">Blocked periods</h2>
          <p className="mb-4 text-sm text-muted">Red periods are used by nobody in {data.semester?.name}, for example a Friday prayer break.</p>
          <CellGrid selected={blocked} onToggle={(d, p) => setBlocked((s) => toggleIn(s, d, p))} tone="danger" />
          <div className="mt-4"><Button icon={Save} loading={saving === 'b'} onClick={saveBlocked}>Save blocked periods</Button></div>
        </Card>
      </div>
    </>
  )
}
