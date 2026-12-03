// Loads the reference data (teachers, rooms, sections, courses, offerings ...) once after sign-in
// and shares it with every page. Also builds the scheduler input for the selected semester.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/index.js'
import { buildSchedulerInput, sectionCode } from '../api/mapInput.js'
import { useAuth } from './AuthContext.jsx'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const { user } = useAuth()
  const [raw, setRaw] = useState(null)
  const [error, setError] = useState(null)
  const [semesterId, setSemesterId] = useState(null)

  const refresh = useCallback(async () => {
    const data = await api.loadRaw()
    setRaw(data)
    setSemesterId((current) => {
      if (current && data.semesters.some((s) => s.id === current)) return current
      return (data.semesters.find((s) => s.is_active) ?? data.semesters[0])?.id ?? null
    })
  }, [])

  useEffect(() => {
    if (!user) { setRaw(null); return }
    refresh().catch((e) => setError(e))
  }, [user, refresh])

  const value = useMemo(() => {
    if (!raw) return { loading: !error, error, refresh }
    const by = (rows) => new Map(rows.map((r) => [r.id, r]))
    const sectionsById = by(raw.sections)
    const teachersById = by(raw.teachers)
    const roomsById = by(raw.rooms)
    const coursesById = by(raw.courses)
    const semester = raw.semesters.find((s) => s.id === semesterId) ?? null

    let input = null
    try { input = semester ? buildSchedulerInput(raw, semesterId) : null } catch (e) { console.error(e) }

    const sectionName = (id) => { const s = sectionsById.get(id); return s ? `BSE ${sectionCode(s)}` : `#${id}` }
    const sectionShort = (id) => { const s = sectionsById.get(id); return s ? sectionCode(s) : `#${id}` }
    return {
      loading: false, error, refresh, raw, semester, semesterId, setSemesterId, input,
      sectionsById, teachersById, roomsById, coursesById,
      sectionName, sectionShort,
      teacherName: (id) => teachersById.get(id)?.name ?? `#${id}`,
      roomName: (id) => roomsById.get(id)?.name ?? `#${id}`,
      // sections that take part in the selected semester (Fall = levels 1,3,5,7)
      semesterSections: input ? raw.sections.filter((s) => input.sections.some((x) => x.id === s.id)) : [],
    }
  }, [raw, semesterId, error, refresh])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export const useData = () => useContext(DataContext)
