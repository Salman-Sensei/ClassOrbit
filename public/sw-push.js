// Service worker for push notifications only. It does not cache anything.

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data?.json() ?? {} } catch { /* show the default text */ }
  event.waitUntil(self.registration.showNotification(data.title || 'ClassOrbit', {
    body: data.body || 'You have a new notification.',
    icon: '/images/icon-192.png',
    badge: '/images/badge-96.png',
    tag: `classorbit-${data.id ?? 'general'}`,
    data: { id: data.id, url: data.url || '/app' },
  }))
})

// Open the right page: reuse a ClassOrbit tab when there is one, otherwise open a new one.
// The "notification" parameter lets the app mark it as read.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { id, url } = event.notification.data ?? {}
  const target = new URL(url || '/app', self.location.origin)
  if (id) target.searchParams.set('notification', id)

  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const tab = tabs.find((t) => new URL(t.url).pathname.startsWith('/app'))
    if (!tab) return self.clients.openWindow(target.href)
    tab.postMessage({ type: 'open-notification', path: target.pathname + target.search })
    return tab.focus()
  })())
})
