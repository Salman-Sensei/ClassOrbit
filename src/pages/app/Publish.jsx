// Publish: one click makes a draft visible to faculty and students. The database function
// publish_timetable() checks completeness, and archives the old version. The database then notifies everyone.

import { Send, Trash2, Undo2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/index.js'
import DraftPicker, { statusBadge } from '../../components/DraftPicker.jsx'
import { Button, Card, EmptyState, PageHeader, useConfirm, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { errorMessage } from '../../lib/utils.js'
import { analyse } from './Report.jsx'

export default function Publish() {
  const data = useData()
  const { draft, placements, list, reloadList, reloadLoaded } = useDraft()
  const toast = useToast()
  const [confirm, dialog] = useConfirm()
  const result = useMemo(() => (draft ? analyse(data, placements) : null), [data, draft, placements])

  if (!draft) return <><PageHeader title="Publish" /><EmptyState title="Nothing to publish" action={<Link to="/app/generate"><Button>Generate a timetable</Button></Link>}>Generate a draft first.</EmptyState></>

  const checks = [
    { ok: draft.status === 'draft', text: draft.status === 'draft' ? 'This version is a draft' : `This version is already ${draft.status}` },
    { ok: result.clashes.length === 0, text: result.clashes.length ? `${result.clashes.length} clash(es) found` : 'No clashes' },
    { ok: (draft.unplaced ?? []).length === 0, text: (draft.unplaced ?? []).length ? `${draft.unplaced.length} session(s) still unplaced` : 'Every session is placed' },
    { ok: result.incomplete.length === 0, text: result.incomplete.length ? `${result.incomplete.length} offering(s) incomplete` : 'Every offering has all its periods' },
  ]
  const ready = checks.every((c) => c.ok)

  const publish = async () => {
    if (!(await confirm({ title: `Publish version ${draft.version}?`, message: 'Faculty and students will see this timetable and be notified. The previously published version is archived.', confirmLabel: 'Publish' }))) return
    try { await api.timetables.publish(draft.id); await reloadList(draft.id); await reloadLoaded(); toast.success(`Version ${draft.version} is published`) } catch (e) { toast.error(errorMessage(e)) }
  }
  const unpublish = async () => {
    if (!(await confirm({ title: `Unpublish version ${draft.version}?`, message: 'Faculty and students stop seeing it and are notified. The version goes back to a draft you can edit or delete.', danger: true, confirmLabel: 'Unpublish' }))) return
    try { await api.timetables.unpublish(draft.id); await reloadList(draft.id); await reloadLoaded(); toast.success(`Version ${draft.version} is a draft again`) } catch (e) { toast.error(errorMessage(e)) }
  }
  const remove = async (t) => {
    if (!(await confirm({ title: `Delete version ${t.version}?`, message: 'The draft and its classes are removed.', danger: true, confirmLabel: 'Delete' }))) return
    try { await api.timetables.remove(t.id); await reloadList(); toast.success('Deleted') } catch (e) { toast.error(errorMessage(e)) }
  }

  return (
    <>
      <PageHeader title="Publish" intro="Only a clean draft can be published. A published version can be unpublished." actions={<DraftPicker />} />
      <Card className="mb-8 p-5">
        <h2 className="mb-3 text-lg font-semibold">Version {draft.version} {statusBadge(draft.status)}</h2>
        {draft.status !== 'draft' ? <p className="text-sm text-muted">This version is {draft.status}. {draft.status === 'published' ? 'Unpublish it to edit or delete it.' : 'Only a draft can be published; generate a new version to change the timetable.'}</p> : <ul className="space-y-1.5 text-sm">{checks.map((c) => <li key={c.text} className={c.ok ? 'text-ok' : 'text-danger'}>{c.ok ? 'Passed' : 'Failed'}: <span className="text-ink">{c.text}</span></li>)}</ul>}
        {draft.status === 'published'
          ? <Button className="mt-4" variant="outline" icon={Undo2} onClick={unpublish}>Unpublish version {draft.version}</Button>
          : <Button className="mt-4" icon={Send} disabled={!ready || draft.status !== 'draft'} onClick={publish}>Publish version {draft.version}</Button>}
      </Card>
      <h2 className="mb-3 text-lg font-semibold">History</h2>
      <Card className="divide-y divide-line">
        {list.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="font-medium">Version {t.version}</span>{statusBadge(t.status)}
            <span className="text-sm text-muted">{t.published_at ? `Published ${new Date(t.published_at).toLocaleString()}` : t.note}</span>
            <div className="ml-auto flex gap-1"><Button size="sm" variant="ghost" onClick={() => reloadList(t.id)}>Select</Button>{t.status === 'draft' && <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(t)}>Delete</Button>}</div>
          </div>
        ))}
      </Card>
      {dialog}
    </>
  )
}
