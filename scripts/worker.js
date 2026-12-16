/* Only precache the public build inventory. No user URLs or documents. */
const prefix = 'filekit:' + self.registration.scope + ':'
const cacheName = prefix + revision
const known = new Set(files.map((f) => new URL(f, self.location.href).href))
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      try {
        for (let i = 0; i < files.length; i += 24)
          await cache.addAll(
            files
              .slice(i, i + 24)
              .map((f) => new Request(f, { cache: 'reload', credentials: 'same-origin' })),
          )
      } catch (error) {
        // Do not leave an incomplete new revision in storage. The old active cache is untouched.
        await caches.delete(cacheName).catch(() => {})
        throw error
      }
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url =
    event.request.mode === 'navigate' &&
    new URL(event.request.url).pathname === new URL(self.registration.scope).pathname
      ? new URL('index.html', self.location.href).href
      : event.request.url
  if (known.has(url))
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(url)) || fetch(event.request)),
    )
})

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'filekit:offline-status' || !event.ports[0]) return
  const port = event.ports[0]
  event.waitUntil(
    (async () => {
      let ready = false
      try {
        if (await caches.has(cacheName)) {
          const cache = await caches.open(cacheName)
          const keys = new Set((await cache.keys()).map((request) => request.url))
          ready = keys.size === known.size && [...known].every((url) => keys.has(url))
        }
      } catch {}
      port.postMessage({ ready })
      port.close()
    })(),
  )
})
