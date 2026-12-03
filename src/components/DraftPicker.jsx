import { Badge, Select } from './ui.jsx'
import { useDraft } from '../context/DraftContext.jsx'

const TONE = { draft: 'warn', published: 'ok', archived: 'neutral' }
export const statusBadge = (status) => <Badge tone={TONE[status]}>{status}</Badge>

/** Choose which version of the timetable the page works on. */
export default function DraftPicker() {
  const { list, draftId, setDraftId } = useDraft()
  if (!list.length) return null
  return (
    <Select aria-label="Timetable version" className="w-56" value={draftId ?? ''} onChange={(e) => setDraftId(Number(e.target.value))}>
      {list.map((t) => <option key={t.id} value={t.id}>Version {t.version} ({t.status})</option>)}
    </Select>
  )
}
