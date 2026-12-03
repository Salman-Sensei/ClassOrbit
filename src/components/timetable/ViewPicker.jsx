// "Show me this section / this teacher / this room / this level" selector,
// shared by Editor, Views and My pages.

import { useData } from '../../context/DataContext.jsx'
import { Select } from '../ui.jsx'

/** Keep only the placements that belong to the chosen section, teacher, room or level. */
export function filterPlacements(placements, view, sections = []) {
  if (!view || view.id == null) return placements
  if (view.type === 'section') return placements.filter((p) => p.sectionIds.includes(view.id))
  if (view.type === 'teacher') return placements.filter((p) => p.teacherIds.includes(view.id))
  if (view.type === 'level') {
    const allowed = new Set(sections.filter((s) => s.level_id === view.id).map((s) => s.id))
    return placements.filter((p) => p.sectionIds.some((id) => allowed.has(id)))
  }
  return placements.filter((p) => p.roomId === view.id)
}

export function useViewOptions() {
  const data = useData()
  const levels = [...new Set(data.semesterSections.map((s) => s.level_id))]
    .sort((a, b) => a - b)
    .map((lvl) => ({ id: lvl, label: `Level ${lvl} (BSE ${lvl}A–C)` }))

  return {
    section: [...data.semesterSections].sort((a, b) => a.level_id - b.level_id || a.name.localeCompare(b.name)).map((s) => ({ id: s.id, label: data.sectionName(s.id) })),
    teacher: [...data.raw.teachers].sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({ id: t.id, label: t.name })),
    room: [...data.raw.rooms].sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ id: r.id, label: r.name })),
    level: levels,
  }
}

export default function ViewPicker({ value, onChange, includeLevel = false }) {
  const options = useViewOptions()
  return (
    <div className="flex flex-wrap gap-2">
      <Select aria-label="View by" className="w-32" value={value.type} onChange={(e) => onChange({ type: e.target.value, id: options[e.target.value][0]?.id ?? null })}>
        <option value="section">Section</option>
        <option value="teacher">Teacher</option>
        <option value="room">Room</option>
        {includeLevel && <option value="level">Level</option>}
      </Select>
      <Select aria-label="Which one" className="w-56" value={value.id ?? ''} onChange={(e) => onChange({ ...value, id: Number(e.target.value) })}>
        {options[value.type].map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </Select>
    </div>
  )
}
