// Browse any version of the timetable by section, teacher, room or level, and download/print as PDF.

import { Download, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DraftPicker from '../../components/DraftPicker.jsx'
import FypNote, { FYP_NOTE } from '../../components/timetable/FypNote.jsx'
import TimetableGrid, { makeDescriber } from '../../components/timetable/TimetableGrid.jsx'
import ViewPicker, { filterPlacements, useViewOptions } from '../../components/timetable/ViewPicker.jsx'
import { Button, EmptyState, PageHeader, useToast } from '../../components/ui.jsx'
import { useData } from '../../context/DataContext.jsx'
import { useDraft } from '../../context/DraftContext.jsx'
import { downloadTimetablePDF } from '../../lib/pdf.js'
import { errorMessage } from '../../lib/utils.js'

export default function Views() {
  const data = useData()
  const toast = useToast()
  const { draft, placements } = useDraft()
  const options = useViewOptions()
  const [view, setView] = useState({ type: 'section', id: options.section[0]?.id ?? null })
  const [printAll, setPrintAll] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)

  useEffect(() => {
    if (!printAll) return undefined
    const t = setTimeout(() => { window.print(); setPrintAll(false) }, 400)
    return () => clearTimeout(t)
  }, [printAll])

  if (!draft) {
    return (
      <>
        <PageHeader title="Browse views" />
        <EmptyState title="No timetable yet" action={<Link to="/app/generate"><Button>Generate one</Button></Link>}>Nothing to browse until a draft exists.</EmptyState>
      </>
    )
  }

  const label = options[view.type]?.find((o) => o.id === view.id)?.label ?? 'Timetable'
  const describe = makeDescriber(data, { sections: view.type !== 'section' })
  const levelSections = view.type === 'level'
    ? [...data.semesterSections].filter((s) => s.level_id === view.id).sort((a, b) => a.name.localeCompare(b.name))
    : []

  const exportPdf = async (allSections = false) => {
    setPdfBusy(true)
    try {
      const subtitle = `${data.semester?.name ?? ''} · Version ${draft.version} · BSE, Bahria University Karachi`
      let sheets
      if (allSections) {
        sheets = options.section.map((s) => ({
          title: s.label,
          note: s.label.startsWith('BSE 7') ? FYP_NOTE : undefined,
          subtitle,
          placements: filterPlacements(placements, { type: 'section', id: s.id }),
          describe: makeDescriber(data),
        }))
      } else if (view.type === 'level') {
        sheets = levelSections.map((s) => ({
          title: data.sectionName(s.id),
          note: view.id === 7 ? FYP_NOTE : undefined,
          subtitle,
          placements: filterPlacements(placements, { type: 'section', id: s.id }),
          describe: makeDescriber(data),
        }))
      } else {
        sheets = [{
          title: label,
          note: view.type === 'teacher' || label.startsWith('BSE 7') ? FYP_NOTE : undefined,
          subtitle,
          placements: filterPlacements(placements, view, data.semesterSections),
          describe,
        }]
      }
      const slug = (allSections ? 'all-sections' : label).toLowerCase().replace(/[^a-z0-9]+/g, '-')
      await downloadTimetablePDF(sheets, `${slug}-v${draft.version}.pdf`)
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Browse views"
          intro="Section, teacher, room or level. Download or print."
          actions={
            <>
              <DraftPicker />
              <Button icon={Download} loading={pdfBusy} onClick={() => exportPdf(false)}>Download PDF</Button>
              <Button variant="outline" icon={Download} loading={pdfBusy} onClick={() => exportPdf(true)}>All sections PDF</Button>
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>Print</Button>
              <Button variant="outline" icon={Printer} onClick={() => setPrintAll(true)}>Print all</Button>
            </>
          }
        />
        <div className="mb-4"><ViewPicker value={view} onChange={setView} includeLevel /></div>
      </div>

      {printAll ? (
        options.section.map((s) => (
          <div key={s.id} className="print-page mb-8">
            <h2 className="mb-2 text-xl font-semibold">{s.label} · {data.semester?.name} · version {draft.version}</h2>
            <TimetableGrid placements={filterPlacements(placements, { type: 'section', id: s.id })} describe={makeDescriber(data)} />
          </div>
        ))
      ) : view.type === 'level' ? (
        <div className="space-y-8">
          {levelSections.map((s) => (
            <div key={s.id} className="print-page">
              <h2 className="mb-2 text-xl font-semibold">{data.sectionName(s.id)} · {data.semester?.name} · version {draft.version}</h2>
              <TimetableGrid placements={filterPlacements(placements, { type: 'section', id: s.id })} describe={makeDescriber(data)} />
            </div>
          ))}
          {view.id === 7 && <FypNote />}
        </div>
      ) : (
        <>
          <h2 className="mb-2 hidden text-xl font-semibold print:block">{label} · {data.semester?.name} · version {draft.version}</h2>
          <TimetableGrid placements={filterPlacements(placements, view, data.semesterSections)} describe={describe} />
          {(view.type === 'teacher' || (view.type === 'section' && label.startsWith('BSE 7'))) && <FypNote />}
        </>
      )}
    </>
  )
}
