import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { IS_CONFIGURED } from './config/env.js'
import './styles/globals.css'

// Without Supabase keys nothing else is loaded: the person sees what to fix.
const Entry = IS_CONFIGURED
  ? (await import('./Root.jsx')).default
  : (await import('./SetupRequired.jsx')).default

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Entry />
  </StrictMode>,
)
