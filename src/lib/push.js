// Web push in the browser: permission, service worker and subscription.
// Saving the subscription on the server is done through api.push.

import { api } from '../api/index.js'
import { VAPID_PUBLIC_KEY } from '../config/env.js'

const SERVICE_WORKER = '/sw-push.js'

export const isPushSupported = () =>
  Boolean(VAPID_PUBLIC_KEY) && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** The VAPID key is base64url text; the browser wants bytes. */
export function keyToBytes(base64url) {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

// The choice is remembered per user, so a shared computer never turns push on for the next person.
const choiceKey = (userId) => `classorbit-push:${userId}`
const wantsPush = (userId) => localStorage.getItem(choiceKey(userId)) === 'on'

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER)
  return (await registration?.pushManager.getSubscription()) ?? null
}

async function subscribe() {
  await navigator.serviceWorker.register(SERVICE_WORKER)
  const registration = await navigator.serviceWorker.ready
  const key = keyToBytes(VAPID_PUBLIC_KEY)
  let subscription = await registration.pushManager.getSubscription()
  // made with an older key: the server could not send to it any more
  const usedKey = subscription && new Uint8Array(subscription.options.applicationServerKey ?? [])
  if (subscription && String(usedKey) !== String(key)) { await subscription.unsubscribe(); subscription = null }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await api.push.save(subscription.toJSON())
}

/** Asks for permission (must be called from a click) and subscribes this browser. */
export async function enablePush(userId) {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in the browser settings.')
  await subscribe()
  localStorage.setItem(choiceKey(userId), 'on')
}

/** Stops push on this browser. */
async function dropSubscription() {
  const subscription = await currentSubscription()
  if (!subscription) return
  try { await api.push.remove(subscription.endpoint) } finally { await subscription.unsubscribe() }
}

export async function disablePush(userId) {
  localStorage.removeItem(choiceKey(userId))
  await dropSubscription()
}

/** Runs after sign-in: restores push for a user who wants it, clears what a previous user left. Returns on / off. */
export async function syncPush(userId) {
  if (!isPushSupported()) return false
  if (wantsPush(userId) && Notification.permission === 'granted') { await subscribe(); return true }
  await dropSubscription()
  return false
}

/** Runs before sign-out. The choice is kept, so push comes back when this user signs in again. */
export async function releasePush() {
  if (isPushSupported()) await dropSubscription()
}
