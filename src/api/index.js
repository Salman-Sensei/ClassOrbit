// The one place that picks a backend. Pages import { api } from here and never care which one it is.
// (Top-level await: the Supabase code, and its keys, are only loaded when they are needed.)
import { IS_DEMO } from '../config/env.js'

export const api = IS_DEMO
  ? (await import('./demoApi.js')).default
  : (await import('./supabaseApi.js')).default

export const isDemo = IS_DEMO
