// Edge Function "send-push": delivers notifications to browsers that switched push on.
// The database wakes it after new rows land in public.notifications (trigger notifications_push).
// It collects unsent notifications with claim_push_batch() and sends each one as an encrypted web push.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const env = (name: string) => Deno.env.get(name) ?? ''
const secretKey = env('SUPABASE_SECRET_KEYS') ? JSON.parse(env('SUPABASE_SECRET_KEYS')).default : env('SUPABASE_SERVICE_ROLE_KEY')
const supabase = createClient(env('SUPABASE_URL'), secretKey, { auth: { persistSession: false } })

const vapidDetails = {
  subject: env('VAPID_SUBJECT') || env('SUPABASE_URL'),
  publicKey: env('VAPID_PUBLIC_KEY'),
  privateKey: env('VAPID_PRIVATE_KEY'),
}

type Message = {
  id: number; title: string; body: string | null; href: string
  subscription_id: number; endpoint: string; p256dh: string; auth: string
}

const PARALLEL = 50

/** Sends one push. Returns the subscription id when the browser no longer exists, otherwise null. */
async function send(m: Message): Promise<number | null> {
  try {
    const request = webpush.generateRequestDetails(
      { endpoint: m.endpoint, keys: { p256dh: m.p256dh, auth: m.auth } },
      JSON.stringify({ id: m.id, title: m.title, body: m.body ?? '', url: m.href }),
      { vapidDetails, TTL: 24 * 60 * 60 },
    )
    const response = await fetch(request.endpoint, {
      method: 'POST', headers: request.headers as Record<string, string>, body: request.body, signal: AbortSignal.timeout(10_000),
    })
    const text = await response.text()
    if (response.status === 404 || response.status === 410) return m.subscription_id
    if (!response.ok) console.error(`push ${m.id}: ${response.status} ${text}`)
  } catch (error) {
    console.error(`push ${m.id}:`, error)
  }
  return null
}

async function drain() {
  for (;;) {
    const { data, error } = await supabase.rpc('claim_push_batch')
    if (error) throw new Error(error.message)
    if (!data.claimed) return

    const gone: number[] = []
    for (let i = 0; i < data.messages.length; i += PARALLEL) {
      const results = await Promise.all(data.messages.slice(i, i + PARALLEL).map(send))
      gone.push(...results.filter((id): id is number => id !== null))
    }
    if (gone.length) await supabase.from('push_subscriptions').delete().in('id', gone)
  }
}

Deno.serve(() => {
  // checked before claiming, so a missing key does not use up the notifications
  if (!vapidDetails.publicKey || !vapidDetails.privateKey) {
    console.error('VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set')
    return new Response('Push is not configured', { status: 500 })
  }
  // answer at once, keep sending in the background
  // deno-lint-ignore no-explicit-any
  ;(globalThis as any).EdgeRuntime?.waitUntil(drain().catch((error) => console.error(error)))
  return new Response(null, { status: 202 })
})
