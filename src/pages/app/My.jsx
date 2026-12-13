// What faculty and students see: only their own classes from the published timetable.
// (The database enforces this with Row Level Security; the page just draws what it is given.)

import { CalendarX, Download, Printer } from 'lucide-react'
import { useState } from 'react'
import FypNote, { FYP_NOTE } from '../../components/timetable/FypNote.jsx'
import TimetableGrid, { makeDescriber } from '../../components/timetable/TimetableGrid.jsx'
import { Button, EmptyState, PageHeader, Spinner, useToast } from '../../components/ui.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { downloadTimetablePDF } from '../../lib/pdf.js'
import { errorMessage } from '../../lib/utils.js'

export default function My() {
  const { profile, isFaculty, isCoordinator } = useAuth()
  const data = useData()
  const toast = useToast()
  const { draft, placements, busy } = useDraft()
  const [pdfBusy, setPdfBusy] = useState(false)

  if (busy && !draft) return <Spinner />
  if (!draft) {
    return (
      <>
        <PageHeader title="My timetable" />
        <EmptyState icon={CalendarX} title="No published timetable yet">When the advisor publishes the {data.semester?.name} timetable it appears here and you get a notification.</EmptyState>
      </>
    )
  }

  const linked = isFaculty ? profile?.teacher_id : profile?.section_id
  const showFyp = isFaculty || isCoordinator || data.sectionShort(profile?.section_id).startsWith('7')
  const describe = makeDescriber(data, { sections: isFaculty, teachers: !isFaculty })

  const exportPdf = async () => {
    setPdfBusy(true)
    try {
      const title = isFaculty
        ? (profile?.full_name ?? 'Faculty timetable')
        : profile?.section_id
          ? data.sectionName(profile.section_id)
          : 'My timetable'
      await downloadTimetablePDF(
        [{
          title,
          note: showFyp ? FYP_NOTE : undefined,
          subtitle: `${data.semester?.name ?? ''} · Version ${draft.version} · BSE, Bahria University Karachi`,
          placements,
          describe,
        }],
        `my-timetable-v${draft.version}.pdf`,
      )
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="My timetable"
        intro={`${data.semester?.name}, version ${draft.version}${isCoordinator ? '' : isFaculty ? '' : ' · your section'}`}
        actions={
          <>
            <Button icon={Download} loading={pdfBusy} onClick={exportPdf}>Download PDF</Button>
            <Button variant="outline" icon={Printer} onClick={() => window.print()}>Print</Button>
          </>
        }
      />
      {!linked && !isCoordinator && (
        <p className="mb-4 rounded-lg border border-line bg-raised p-3 text-sm text-muted">
          Your account is not linked to a {isFaculty ? 'teacher' : 'section'} yet, so no classes are shown. Ask the advisor to link it.
        </p>
      )}
      <TimetableGrid placements={placements} describe={describe} />
      {showFyp && <FypNote />}
    </>
  )
}
