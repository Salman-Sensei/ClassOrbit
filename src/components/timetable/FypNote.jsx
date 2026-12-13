// FYP is not a weekly class: two presentation days per semester, fixed by the advisor on a day
// when every teacher is free (usually Friday, Saturday or Sunday). So it is shown as a note
// under the grid and never takes a slot, a room or a teacher.

import { Info } from 'lucide-react'

export const FYP_NOTE = 'FYP: two presentation days per semester. The advisor announces the dates.'

export default function FypNote() {
  return (
    <p className="mt-3 flex items-center gap-2 text-sm text-muted">
      <Info className="size-4 shrink-0" aria-hidden />
      {FYP_NOTE}
    </p>
  )
}
