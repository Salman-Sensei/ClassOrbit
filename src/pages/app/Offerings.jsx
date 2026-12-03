// Offerings: "this course, taught by these teachers, to these sections, N periods a week".
// This one table feeds the whole generator, so the form explains the special cases:
//   combined class  = several sections ticked on one offering
//   parallel electives = offerings that share an elective block (they run at the same time)
//   co-taught lab   = more than one teacher ticked
//   no teacher      = leave teachers empty (for example FYP)

import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { api } from '../../api/index.js'
import { Badge, Button, Card, ChipPicker, EmptyState, Field, IconButton, Input, Modal, PageHeader, Select, useConfirm, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { errorMessage } from '../../lib/utils.js'

export default function Offerings() {
  const data = useData()
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('all')
  const [editing, setEditing] = useState(null)

  const { raw, semesterId } = data
  const courses = data.coursesById
  const rows = useMemo(() => {
    const sectionsOf = (id) => raw.offering_sections.filter((x) => x.offering_id === id).map((x) => x.section_id)
    const teachersOf = (id) => raw.offering_teachers.filter((x) => x.offering_id === id).map((x) => x.teacher_id)
    return raw.offerings.filter((o) => o.semester_id === semesterId).map((o) => ({
      ...o, course: courses.get(o.course_id), sectionIds: sectionsOf(o.id), teacherIds: teachersOf(o.id),
    }))
  }, [raw, semesterId, courses])

  const shown = rows.filter((o) => {
    const text = `${o.course?.title} ${o.group_label ?? ''} ${o.teacherIds.map(data.teacherName).join(' ')}`.toLowerCase()
    const levels = o.sectionIds.map((id) => data.sectionsById.get(id)?.level_id)
    return text.includes(query.toLowerCase()) && (level === 'all' || levels.includes(Number(level)))
  }).sort((a, b) => (Math.min(...a.sectionIds.map((id) => data.sectionsById.get(id)?.level_id ?? 9)) - Math.min(...b.sectionIds.map((id) => data.sectionsById.get(id)?.level_id ?? 9))) || a.course.title.localeCompare(b.course.title))

  const remove = async (o) => {
    if (!(await confirm({ title: 'Delete offering?', message: `${o.course.title} will be removed from this semester.`, danger: true, confirmLabel: 'Delete' }))) return
    try { await api.offerings.remove(o.id); await data.refresh(); toast.success('Deleted') } catch (e) { toast.error(errorMessage(e)) }
  }

  return (
    <>
      <PageHeader title="Offerings" intro={`What is taught in ${data.semester?.name}. The generator reads this list, so keep it exact.`}
        actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add offering</Button>} />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-3 text-faint" />
          <Input aria-label="Search offerings" placeholder="Search course or teacher" className="w-64 pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <Select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)} className="w-36">
          <option value="all">All levels</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>Level {n}</option>)}
        </Select>
        <span className="self-center text-sm text-muted">{shown.length} of {rows.length}</span>
      </div>
      {rows.length === 0 ? <EmptyState title="No offerings in this semester">Add offerings, then generate a timetable.</EmptyState> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted"><tr>
              {['Course', 'Sections', 'Teachers', 'Periods', 'Room', ''].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id} className="border-b border-line align-top last:border-0 hover:bg-raised/60">
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{o.course.title}{o.group_label && <span className="text-muted"> ({o.group_label})</span>}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {o.course.kind === 'lab' && <Badge tone="lagoon">Lab</Badge>}
                      {o.sectionIds.length > 1 && <Badge tone="warn">Combined</Badge>}
                      {o.elective_block_id && <Badge>Parallel elective</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">{o.sectionIds.map(data.sectionShort).join(', ')}</td>
                  <td className="px-4 py-2.5">{o.teacherIds.length ? o.teacherIds.map(data.teacherName).join(' / ') : <span className="text-faint">no teacher</span>}</td>
                  <td className="px-4 py-2.5">{o.periods_per_week}{o.block_sizes && <span className="text-faint"> ({o.block_sizes.join('+')})</span>}</td>
                  <td className="px-4 py-2.5">{o.fixed_room_id ? data.roomName(o.fixed_room_id) : <span className="text-muted">{o.room_kind}</span>}</td>
                  <td className="px-2 py-1.5"><div className="flex justify-end"><IconButton icon={Pencil} label="Edit" onClick={() => setEditing(o)} /><IconButton icon={Trash2} label="Delete" onClick={() => remove(o)} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {editing && <OfferingForm offering={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await data.refresh() }} />}
      {confirmDialog}
    </>
  )
}

function OfferingForm({ offering, onClose, onSaved }) {
  const data = useData()
  const toast = useToast()
  const [v, setV] = useState(() => ({
    course_id: offering?.course_id ?? data.raw.courses[0]?.id ?? '',
    periods_per_week: offering?.periods_per_week ?? 3,
    block_sizes: offering?.block_sizes?.join(',') ?? '',
    room_kind: offering?.room_kind ?? 'classroom',
    fixed_room_id: offering?.fixed_room_id ?? '',
    elective_block_id: offering?.elective_block_id ?? '',
    group_label: offering?.group_label ?? '',
    expected_size: offering?.expected_size ?? '',
    sectionIds: offering?.sectionIds ?? [],
    teacherIds: offering?.teacherIds ?? [],
  }))
  const [saving, setSaving] = useState(false)
  const set = (k, val) => setV((s) => ({ ...s, [k]: val }))
  const num = (x) => (x === '' || x == null ? null : Number(x))

  const sectionOptions = data.semesterSections.map((s) => ({ id: s.id, label: data.sectionShort(s.id) }))
  const teacherOptions = [...data.raw.teachers].sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({ id: t.id, label: t.name }))
  const blocks = data.raw.elective_blocks.filter((b) => b.semester_id === data.semesterId)
  const course = data.coursesById.get(Number(v.course_id))

  const submit = async (e) => {
    e.preventDefault()
    const sizes = v.block_sizes.trim() ? v.block_sizes.split(/[,+ ]+/).filter(Boolean).map(Number) : null
    if (sizes?.some((n) => !Number.isInteger(n) || n < 1)) return toast.error('Block sizes look like 2,1 (whole numbers)')
    if (sizes && sizes.reduce((a, b) => a + b, 0) !== Number(v.periods_per_week)) return toast.error(`Block sizes must add up to ${v.periods_per_week} periods`)
    if (!v.sectionIds.length) return toast.error('Pick at least one section')
    setSaving(true)
    try {
      await api.offerings.save({
        ...(offering ? { id: offering.id } : {}),
        semester_id: data.semesterId,
        course_id: Number(v.course_id),
        periods_per_week: Number(v.periods_per_week),
        block_sizes: sizes,
        room_kind: course?.kind === 'lab' ? 'lab' : v.room_kind,
        fixed_room_id: num(v.fixed_room_id),
        elective_block_id: num(v.elective_block_id),
        group_label: v.group_label.trim() || null,
        expected_size: num(v.expected_size),
      }, v.sectionIds, v.teacherIds)
      toast.success('Offering saved')
      await onSaved()
    } catch (err) { toast.error(errorMessage(err)) } finally { setSaving(false) }
  }

  const newBlock = async () => {
    const name = window.prompt('Name for the parallel elective block (for example "Level 7 electives")')
    if (!name?.trim()) return
    try {
      const row = await api.table.insert('elective_blocks', { semester_id: data.semesterId, name: name.trim() })
      await data.refresh(); set('elective_block_id', row.id)
    } catch (err) { toast.error(errorMessage(err)) }
  }

  return (
    <Modal open wide onClose={onClose} title={offering ? 'Edit offering' : 'Add offering'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" form="offering-form" loading={saving}>Save offering</Button></>}>
      <form id="offering-form" onSubmit={submit} className="space-y-4">
        <Field label="Course">{(id) => (
          <Select id={id} value={v.course_id} onChange={(e) => set('course_id', e.target.value)}>
            {[...data.raw.courses].sort((a, b) => a.title.localeCompare(b.title)).map((c) => <option key={c.id} value={c.id}>{c.title}{c.kind === 'lab' ? ' (lab)' : ''}</option>)}
          </Select>)}
        </Field>
        <Field label="Sections" hint="Tick more than one for a combined class.">{() => <ChipPicker options={sectionOptions} value={v.sectionIds} onChange={(x) => set('sectionIds', x)} />}</Field>
        <Field label="Teachers" hint="Tick two or more for a co-taught lab. Leave empty if the session has no teacher (for example FYP).">{() => <ChipPicker options={teacherOptions} value={v.teacherIds} onChange={(x) => set('teacherIds', x)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Periods per week">{(id) => <Input id={id} type="number" min="1" max="9" value={v.periods_per_week} onChange={(e) => set('periods_per_week', e.target.value)} />}</Field>
          <Field label="Block sizes" hint="Optional. 3 periods as 2,1 means one double and one single.">{(id) => <Input id={id} value={v.block_sizes} placeholder="auto" onChange={(e) => set('block_sizes', e.target.value)} />}</Field>
          <Field label="Room type">{(id) => <Select id={id} disabled={course?.kind === 'lab'} value={course?.kind === 'lab' ? 'lab' : v.room_kind} onChange={(e) => set('room_kind', e.target.value)}><option value="classroom">Classroom</option><option value="lab">Lab</option></Select>}</Field>
          <Field label="Fixed room" hint="Optional. Use when the course always meets in one room.">{(id) => (
            <Select id={id} value={v.fixed_room_id} onChange={(e) => set('fixed_room_id', e.target.value)}>
              <option value="">Any suitable room</option>{data.raw.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>)}
          </Field>
          <Field label="Expected students" hint="Optional. Overrides the section strength, for electives.">{(id) => <Input id={id} type="number" value={v.expected_size} onChange={(e) => set('expected_size', e.target.value)} />}</Field>
          <Field label="Group label" hint="Optional, for example G1.">{(id) => <Input id={id} value={v.group_label} onChange={(e) => set('group_label', e.target.value)} />}</Field>
        </div>
        <Field label="Parallel elective block" hint="Offerings in the same block are scheduled at the same time, so students can choose between them.">{(id) => (
          <div className="flex gap-2">
            <Select id={id} value={v.elective_block_id} onChange={(e) => set('elective_block_id', e.target.value)}>
              <option value="">Not an elective</option>{blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Button type="button" variant="outline" onClick={newBlock}>New block</Button>
          </div>)}
        </Field>
      </form>
    </Modal>
  )
}
