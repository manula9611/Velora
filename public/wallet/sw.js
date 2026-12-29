// Only the wallet HTML belongs in this cache. Saved passes stay in browser storage.
const shell = '/wallet/pass.html'
const cache = 'velora-wallet-shell-v1'
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const store = await caches.open(cache)
      await store.add(new Request(shell, { cache: 'reload' }))
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.url !== self.location.origin + shell) return
  event.respondWith(
    (async () => {
      const store = await caches.open(cache)
      try {
        const response = await fetch(event.request)
        if (response.ok) {
          await store.put(shell, response.clone())
          return response
        }
      } catch {}
      return (await store.match(shell)) || Response.error()
    })(),
  )
})
