// Which timetable (draft / published / archived) the app is looking at right now.
// Coordinator pages (Generate, Editor, Report, Publish) all share this selection.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/index.js'
import { useAuth } from './AuthContext.jsx'
import { useData } from './DataContext.jsx'

const DraftContext = createContext(null)

export function DraftProvider({ children }) {
  const { user, isCoordinator } = useAuth()
  const { semesterId } = useData()
  const [list, setList] = useState([])
  const [draftId, setDraftId] = useState(null)
  const [loaded, setLoaded] = useState(null) // { draft, placements }
  const [busy, setBusy] = useState(false)

  const reloadList = useCallback(async (preferId) => {
    if (!user || semesterId == null) { setList([]); setDraftId(null); return }
    const rows = await api.timetables.list(semesterId)
    setList(rows)
    setDraftId((current) => {
      if (preferId != null) return preferId
      if (current && rows.some((t) => t.id === current)) return current
      const pick = isCoordinator
        ? rows.find((t) => t.status === 'draft') ?? rows.find((t) => t.status === 'published') ?? rows[0]
        : rows.find((t) => t.status === 'published')
      return pick?.id ?? null
    })
  }, [user, semesterId, isCoordinator])

  useEffect(() => { reloadList().catch(() => setList([])) }, [reloadList])

  const reloadLoaded = useCallback(async () => {
    if (draftId == null) { setLoaded(null); return }
    setBusy(true)
    try { setLoaded(await api.timetables.load(draftId)) } catch { setLoaded(null) } finally { setBusy(false) }
  }, [draftId])

  useEffect(() => { reloadLoaded() }, [reloadLoaded])

  const value = useMemo(() => ({
    list, draftId, setDraftId, busy, reloadList, reloadLoaded,
    draft: loaded?.draft ?? null,
    placements: loaded?.placements ?? [],
  }), [list, draftId, loaded, busy, reloadList, reloadLoaded])

  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>
}

export const useDraft = () => useContext(DraftContext)
