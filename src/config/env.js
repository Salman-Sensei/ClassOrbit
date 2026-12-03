// Reads the Vite environment variables once.
// No Supabase keys in .env  ->  the app runs in DEMO MODE: the real BSE data lives in the browser
// and nothing is sent anywhere. Add the keys and it switches to the real Supabase backend.

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

export const SUPABASE_URL = url
export const SUPABASE_KEY = key
export const IS_DEMO = import.meta.env.VITE_DEMO_MODE === 'true' || !url || !key

export const EMAILJS = {
  serviceId: import.meta.env.VITE_EMAILJS_SERVICE_ID,
  templateId: import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
  publicKey: import.meta.env.VITE_EMAILJS_PUBLIC_KEY,
}

// Used by the "Contact advisor" form when EmailJS is not configured (opens the mail app instead).
export const ADVISOR_EMAIL = import.meta.env.VITE_ADVISOR_EMAIL || ''
