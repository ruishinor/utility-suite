/* Only precache the public build inventory. No user URLs or documents. */
const prefix = 'filekit:' + self.registration.scope + ':'
const cacheName = prefix + revision
const known = new Set(files.map((f) => new URL(f, self.location.href).href))
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName)
      for (let i = 0; i < files.length; i += 24)
        await cache.addAll(
          files
            .slice(i, i + 24)
            .map((f) => new Request(f, { cache: 'reload', credentials: 'same-origin' })),
        )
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
