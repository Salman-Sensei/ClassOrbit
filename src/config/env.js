// Reads the Vite environment variables once.
// ClassOrbit needs Supabase. Without the two keys the app shows a setup screen (see SetupRequired.jsx).

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const SUPABASE_URL = url
export const SUPABASE_KEY = key
export const IS_CONFIGURED = Boolean(url && key)

export const EMAILJS = {
  serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID,
  templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
  publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY,
}

// Public half of the key pair that signs push notifications. Without it the push switch is disabled.
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY || ''

// Used by the "Contact advisor" form when EmailJS is not configured (opens the mail app instead).
export const ADVISOR_EMAIL = import.meta.env.VITE_ADVISOR_EMAIL || ''
