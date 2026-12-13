// Client-side PDF export using pdfmake (lazy-loaded on click so initial page load stays fast).
// Uses the built-in PDF Helvetica standard font so we do not ship 850 kB of embedded TTF data.

import { DAY_NAMES, PERIOD_LABELS, PERIODS } from '../scheduler/index.js'
import { courseHue } from './utils.js'

/** Convert HSL (h 0..360, s 0..100, l 0..100) to #rrggbb for pdfmake cell shading. */
function hslToHex(h, s, l) {
  const s1 = s / 100
  const l1 = l / 100
  const k = (n) => (n + h / 30) % 12
  const a = s1 * Math.min(l1, 1 - l1)
  const f = (n) => Math.round(255 * (l1 - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('')}`
}

/** Build one A4 landscape timetable page definition for pdfmake. */
function buildSheetContent({ title, subtitle, placements, describe, note }) {
  // Index placements by "day|period" -> list of blocks starting at that period, plus covered slots for rowSpan
  const startsAt = new Map()
  const covered = new Set()

  for (const p of placements) {
    const key = `${p.day}|${p.start}`
    if (!startsAt.has(key)) startsAt.set(key, [])
    startsAt.get(key).push(p)
    for (let offset = 1; offset < p.length; offset++) {
      covered.add(`${p.day}|${p.start + offset}`)
    }
  }

  const headerRow = [
    { text: 'Period', style: 'th', alignment: 'center' },
    ...DAY_NAMES.map((d) => ({ text: d, style: 'th', alignment: 'center' })),
  ]

  const body = [headerRow]

  for (const period of PERIODS) {
    const row = [
      {
        stack: [
          { text: String(period), bold: true, fontSize: 10, color: '#14201e' },
          { text: PERIOD_LABELS[period], fontSize: 7, color: '#53665f' },
        ],
        fillColor: '#e8ece5',
        alignment: 'center',
        margin: [2, 6, 2, 6],
      },
    ]

    for (let d = 1; d <= 5; d++) {
      const slotKey = `${d}|${period}`
      if (covered.has(slotKey)) {
        row.push({})
        continue
      }

      const group = startsAt.get(slotKey) ?? []
      if (group.length === 0) {
        row.push({ text: '', margin: [2, 6, 2, 6] })
        continue
      }

      const maxSpan = Math.max(...group.map((p) => p.length))
      const hue = courseHue(group[0].courseTitle)
      const fillColor = hslToHex(hue, 55, 92)

      const cellStack = group.map((p, idx) => {
        const info = describe(p)
        return {
          margin: idx > 0 ? [0, 4, 0, 0] : [0, 0, 0, 0],
          stack: [
            { text: info.title, bold: true, fontSize: 8.5, color: '#14201e' },
            ...info.lines.map((line) => ({ text: line, fontSize: 7.5, color: '#3e4f49' })),
          ],
        }
      })

      row.push({
        stack: cellStack,
        rowSpan: maxSpan > 1 ? maxSpan : undefined,
        fillColor,
        margin: [4, 4, 4, 4],
      })
    }

    body.push(row)
  }

  return [
    { text: title, style: 'title' },
    subtitle ? { text: subtitle, style: 'subtitle', margin: [0, 2, 0, 10] } : { text: '', margin: [0, 0, 0, 8] },
    {
      table: {
        headerRows: 1,
        widths: [58, '*', '*', '*', '*', '*'],
        body,
      },
      layout: {
        hLineWidth: () => 0.75,
        vLineWidth: () => 0.75,
        hLineColor: () => '#8fa199',
        vLineColor: () => '#8fa199',
        paddingLeft: () => 2,
        paddingRight: () => 2,
        paddingTop: () => 2,
        paddingBottom: () => 2,
      },
    },
    ...(note ? [{ text: note, fontSize: 9, color: '#53665f', margin: [0, 8, 0, 0] }] : []),
  ]
}

/**
 * Generate and download a PDF containing one or more weekly timetable sheets.
 * @param {Array<{ title: string, subtitle?: string, placements: object[], describe: Function }>} sheets
 * @param {string} filename
 */
export async function downloadTimetablePDF(sheets, filename = 'timetable.pdf') {
  const [{ default: pdfMake }, helvetica] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/standard-fonts/Helvetica'),
  ])

  pdfMake.addFontContainer(helvetica.default ?? helvetica)

  const content = []
  sheets.forEach((sheet, index) => {
    if (index > 0) content.push({ text: '', pageBreak: 'before' })
    content.push(...buildSheetContent(sheet))
  })

  const docDefinition = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [24, 24, 24, 24],
    defaultStyle: { font: 'Helvetica', fontSize: 8.5, lineHeight: 1.2 },
    styles: {
      title: { fontSize: 15, bold: true, color: '#14201e' },
      subtitle: { fontSize: 9.5, color: '#53665f' },
      th: { fontSize: 9.5, bold: true, color: '#14201e', fillColor: '#e8ece5', margin: [2, 6, 2, 6] },
    },
    content,
  }

  pdfMake.createPdf(docDefinition).download(filename)
}
