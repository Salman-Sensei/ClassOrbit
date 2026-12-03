import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../api/index.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, profile: null, loading: true })

  useEffect(() => {
    let alive = true
    const apply = (session) => alive && setState({ user: session?.user ?? null, profile: session?.profile ?? null, loading: false })
    api.auth.getSession().then(apply).catch(() => alive && setState((s) => ({ ...s, loading: false })))
    const off = api.auth.onChange(apply)
    return () => { alive = false; off() }
  }, [])

  const refreshProfile = useCallback(async () => {
    const session = await api.auth.getSession()
    setState({ user: session?.user ?? null, profile: session?.profile ?? null, loading: false })
  }, [])

  const value = useMemo(() => {
    const role = state.profile?.role ?? null
    return {
      ...state,
      role,
      isCoordinator: role === 'coordinator',
      isFaculty: role === 'faculty',
      isStudent: role === 'student',
      signIn: api.auth.signIn,
      signUp: api.auth.signUp,
      demoSignIn: api.auth.demoSignIn,
      signOut: api.auth.signOut,
      refreshProfile,
    }
  }, [state, refreshProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
