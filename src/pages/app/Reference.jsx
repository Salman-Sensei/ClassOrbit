// One generic page for the simple tables: semesters, teachers, rooms, courses, sections.
// Each table is described by a small config object, so the page code is written once.

import { Pencil, Plus, Trash2, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '../../api/index.js'
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, Select, useConfirm, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { errorMessage, plural } from '../../lib/utils.js'

const KIND = [{ value: 'classroom', label: 'Classroom' }, { value: 'lab', label: 'Lab' }]

const CONFIG = {
  semesters: {
    title: 'Semesters', noun: 'semester', intro: 'Fall teaches levels 1, 3, 5, 7 and Spring teaches 2, 4, 6, 8. Only one semester is active at a time; faculty and students see the active one.',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Fall 2026' },
      { key: 'kind', label: 'Kind', type: 'select', options: [{ value: 'fall', label: 'Fall (levels 1, 3, 5, 7)' }, { value: 'spring', label: 'Spring (levels 2, 4, 6, 8)' }], default: 'fall' },
      { key: 'year', label: 'Year', type: 'number', default: 2026 },
    ],
    columns: (r) => [r.name, r.kind === 'fall' ? 'Fall' : 'Spring', r.year, r.is_active ? <Badge tone="ok">Active</Badge> : ''],
    heads: ['Name', 'Kind', 'Year', ''],
  },
  teachers: {
    title: 'Teachers', noun: 'teacher', intro: 'Everyone who teaches in the department. The email is used to match a faculty login to their timetable.',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'Engr Wajiha Arif' },
      { key: 'email', label: 'Email', type: 'text', placeholder: 'optional' },
    ],
    columns: (r, ctx) => [r.name, r.email ?? '', plural(ctx.loadOf(r.id), 'offering')],
    heads: ['Name', 'Email', 'Teaching'],
  },
  rooms: {
    title: 'Rooms and labs', noun: 'room', intro: 'Classrooms take lectures. Labs take lab blocks (three consecutive periods). Capacity decides which sections fit.',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'E-204' },
      { key: 'kind', label: 'Kind', type: 'select', options: KIND, default: 'classroom' },
      { key: 'capacity', label: 'Capacity', type: 'number', required: true, default: 60, hint: 'Seats. Check these against the real rooms.' },
    ],
    columns: (r) => [r.name, r.kind === 'lab' ? <Badge tone="lagoon">Lab</Badge> : 'Classroom', r.capacity],
    heads: ['Name', 'Kind', 'Capacity'],
  },
  courses: {
    title: 'Courses', noun: 'course', intro: 'A course is a subject. A lab is its own course (for example "Database Systems Lab") so it can have its own teacher and room.',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'code', label: 'Code', type: 'text', placeholder: 'optional, e.g. SEN-311' },
      { key: 'kind', label: 'Kind', type: 'select', options: [{ value: 'theory', label: 'Theory' }, { value: 'lab', label: 'Lab' }], default: 'theory' },
    ],
    columns: (r) => [r.title, r.code ?? '', r.kind === 'lab' ? <Badge tone="lagoon">Lab</Badge> : 'Theory'],
    heads: ['Title', 'Code', 'Kind'],
  },
  sections: {
    title: 'Sections', noun: 'section', intro: 'Levels 1 to 8, sections A, B, C. Strength is compared with room capacity; home room is a soft preference for theory lectures.',
    fields: (ctx) => [
      { key: 'level_id', label: 'Level', type: 'select', options: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: n, label: `Level ${n}` })), default: 1, number: true },
      { key: 'name', label: 'Section', type: 'select', options: ['A', 'B', 'C', 'D'].map((n) => ({ value: n, label: n })), default: 'A' },
      { key: 'strength', label: 'Strength', type: 'number', required: true, default: 35 },
      {
        key: 'home_room_id',
        label: 'Home room',
        type: 'select',
        number: true,
        default: '',
        hint: 'Optional soft preference for this section.',
        options: [
          { value: '', label: 'None' },
          ...ctx.classrooms.map((r) => ({ value: r.id, label: `${r.name} (${r.capacity} seats)` })),
        ],
      },
    ],
    columns: (r, ctx) => [`BSE ${r.level_id}${r.name}`, r.level_id % 2 ? 'Fall' : 'Spring', r.strength, r.home_room_id ? ctx.roomName(r.home_room_id) : <span className="text-faint">none</span>],
    heads: ['Section', 'Runs in', 'Strength', 'Home room'],
  },
}

export default function Reference({ kind }) {
  const cfg = CONFIG[kind]
  const data = useData()
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [editing, setEditing] = useState(null) // null | 'new' | row
  const rows = useMemo(() => {
    const list = [...data.raw[kind]]
    if (kind === 'sections') return list.sort((a, b) => a.level_id - b.level_id || a.name.localeCompare(b.name))
    return list.sort((a, b) => String(a.name ?? a.title).localeCompare(String(b.name ?? b.title)))
  }, [data.raw, kind])

  const loadOf = (teacherId) => data.raw.offering_teachers.filter((x) => x.teacher_id === teacherId).length
  const classrooms = useMemo(
    () => [...data.raw.rooms].filter((r) => r.kind === 'classroom').sort((a, b) => a.name.localeCompare(b.name)),
    [data.raw.rooms],
  )
  const fieldCtx = { classrooms }
  const fields = typeof cfg.fields === 'function' ? cfg.fields(fieldCtx) : cfg.fields

  const remove = async (row) => {
    const label = kind === 'sections' ? `BSE ${row.level_id}${row.name}` : row.name ?? row.title
    if (!(await confirm({ title: `Delete ${cfg.noun}?`, message: `"${label}" will be removed.`, danger: true, confirmLabel: 'Delete' }))) return
    try { await api.table.remove(kind, row.id); await data.refresh(); toast.success('Deleted') } catch (e) { toast.error(errorMessage(e)) }
  }
  const activate = async (row) => {
    try { await api.semesters.setActive(row.id); await data.refresh(); toast.success(`${row.name} is now the active semester`) } catch (e) { toast.error(errorMessage(e)) }
  }

  return (
    <>
      <PageHeader title={cfg.title} intro={cfg.intro} actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add {cfg.noun}</Button>} />
      {rows.length === 0 ? (
        <EmptyState title={`No ${cfg.title.toLowerCase()} yet`} action={<Button icon={Plus} onClick={() => setEditing('new')}>Add {cfg.noun}</Button>}>Add the first one to get started.</EmptyState>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>{cfg.heads.map((h, i) => <th key={i} className="px-4 py-2.5 font-medium">{h}</th>)}<th className="w-32" /></tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0 hover:bg-raised/60">
                  {cfg.columns(row, { loadOf, roomName: data.roomName }).map((cell, i) => <td key={i} className="px-4 py-2.5">{cell}</td>)}
                  <td className="px-2 py-1.5">
                    <div className="flex justify-end">
                      {kind === 'semesters' && !row.is_active && <IconButton icon={Zap} label="Make active" onClick={() => activate(row)} />}
                      <IconButton icon={Pencil} label="Edit" onClick={() => setEditing(row)} />
                      <IconButton icon={Trash2} label="Delete" onClick={() => remove(row)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {editing && <RowForm cfg={cfg} fields={fields} kind={kind} row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await data.refresh() }} />}
      {confirmDialog}
    </>
  )
}

function RowForm({ cfg, fields, kind, row, onClose, onSaved }) {
  const toast = useToast()
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, row?.[f.key] ?? f.default ?? ''])))
  const [saving, setSaving] = useState(false)
  const set = (key, v) => setValues((s) => ({ ...s, [key]: v }))

  const submit = async (e) => {
    e.preventDefault()
    const body = {}
    for (const f of fields) {
      let v = values[f.key]
      if (f.type === 'number' || f.number) v = v === '' ? null : Number(v)
      else if (typeof v === 'string') v = v.trim() || null
      if (f.required && (v === null || v === '')) { toast.error(`${f.label} is required`); return }
      body[f.key] = v
    }
    setSaving(true)
    try {
      if (row) await api.table.update(kind, row.id, body)
      else await api.table.insert(kind, kind === 'semesters' ? { ...body, is_active: false } : body)
      toast.success('Saved')
      await onSaved()
    } catch (err) { toast.error(errorMessage(err)) } finally { setSaving(false) }
  }

  return (
    <Modal open onClose={onClose} title={`${row ? 'Edit' : 'Add'} ${cfg.noun}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="row-form" loading={saving}>Save</Button></>}>
      <form id="row-form" onSubmit={submit} className="space-y-4">
        {fields.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            {(id) => f.type === 'select'
              ? <Select id={id} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
              : <Input id={id} type={f.type === 'number' ? 'number' : 'text'} value={values[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />}
          </Field>
        ))}
      </form>
    </Modal>
  )
}
