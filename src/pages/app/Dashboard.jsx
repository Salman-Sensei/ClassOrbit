// Coordinator home: where the term stands and what to do next.

import { ArrowRight, CheckCircle2, Circle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { statusBadge } from '../../components/DraftPicker.jsx'
import { Card, PageHeader, Stat } from '../../components/ui.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { analyse } from './Report.jsx'

export default function Dashboard() {
  const data = useData()
  const { profile } = useAuth()
  const { list, draft, placements } = useDraft()
  const input = data.input
  const published = list.find((t) => t.status === 'published')
  const latest = list.find((t) => t.status === 'draft')
  const result = draft ? analyse(data, placements) : null
  const clean = draft && result.clashes.length === 0 && (draft.unplaced ?? []).length === 0 && result.incomplete.length === 0

  const steps = [
    { done: (input?.offerings.length ?? 0) > 0, to: '/app/offerings', text: 'Check the offerings for the term' },
    { done: Boolean(latest || published), to: '/app/generate', text: 'Generate a draft' },
    { done: Boolean(clean), to: '/app/report', text: 'Run the clash report' },
    { done: Boolean(published), to: '/app/publish', text: 'Publish to faculty and students' },
  ]
  const next = steps.find((s) => !s.done)

  return (
    <>
      <PageHeader title={`Welcome, ${profile?.full_name?.split(' ')[0] ?? 'advisor'}`} intro={`${data.semester?.name}: ${input?.sections.length ?? 0} sections, ${input?.offerings.length ?? 0} offerings, ${input?.teachers.length ?? 0} teachers.`} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Offerings" value={input?.offerings.length ?? 0} />
        <Stat label="Teachers" value={data.raw.teachers.length} />
        <Stat label="Rooms and labs" value={data.raw.rooms.length} />
        <Stat label="Published version" value={published ? `v${published.version}` : 'none'} hint={published ? 'visible to faculty and students' : 'nothing published yet'} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-semibold">The path to a published timetable</h2>
          <ol className="space-y-1">
            {steps.map((s) => (
              <li key={s.to}>
                <Link to={s.to} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-raised">
                  {s.done ? <CheckCircle2 size={18} className="text-ok" /> : <Circle size={18} className="text-faint" />}
                  <span className={s.done ? 'text-muted' : 'font-medium'}>{s.text}</span>
                  {s === next && <span className="ml-auto flex items-center gap-1 text-sm text-accent-text">Next <ArrowRight size={14} /></span>}
                </Link>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-lg font-semibold">Versions</h2>
          {list.length === 0 ? <p className="text-muted">No versions yet.</p> : (
            <ul className="space-y-2 text-sm">{list.slice(0, 6).map((t) => <li key={t.id} className="flex items-center gap-2">Version {t.version} {statusBadge(t.status)}<span className="ml-auto text-muted">{(t.unplaced?.length ?? 0) ? `${t.unplaced.length} unplaced` : 'complete'}</span></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  )
}
