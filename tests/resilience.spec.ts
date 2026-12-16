import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, extname } from 'node:path'

const input = (page: Page) => page.locator('input[type=file]').first()
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const ready = (page: Page) => expect(button(page, 'Ready offline')).toBeVisible({ timeout: 30000 })
const marker = 'Synthetic-M2-Only-37b9'
async function fixture() {
  const doc = await PDFDocument.create()
  doc.setAuthor(marker)
  doc.addPage([300, 400]).drawText(marker, { x: 20, y: 300 })
  return { name: marker + '.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}
async function saveWorkflow(page: Page, name: string) {
  await page.getByRole('link', { name: 'Workflows' }).click()
  await button(page, 'New workflow').click()
  await page.getByLabel('Workflow name').fill(name)
  await button(page, 'Save workflow').click()
  await expect(page.getByText(name, { exact: true })).toBeVisible()
}
const inventory = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => e.parentPath.slice(4) + '/' + e.name)
  .map((path) => path.replaceAll('\\', '/'))
  .sort()
async function cachePaths(page: Page) {
  return page.evaluate(async () => {
    const keys = (await caches.keys()).filter((key) => key.startsWith('filekit:'))
    return (await Promise.all(keys.map(async (key) =>
      (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname),
    ))).flat().sort()
  })
}

test('local processing uses only application resources and clears session download URLs', async ({ page, context }) => {
  const requests: { url: string; method: string; body: string | null }[] = []
  context.on('request', (req) => requests.push({ url: req.url(), method: req.method(), body: req.postData() }))
  await page.addInitScript(() => {
    const clicked: string[] = [], revoked: string[] = []
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && this.href.startsWith('blob:')) clicked.push(this.href)
      click.call(this)
    }
    const revoke = URL.revokeObjectURL
    URL.revokeObjectURL = (url) => { revoked.push(url); revoke.call(URL, url) }
    Object.assign(window, { filekitTestUrls: { clicked, revoked } })
  })
  await page.goto('/')
  await ready(page)
  await button(page, 'Favorite Merge PDF').click()
  await saveWorkflow(page, 'Synthetic workflow')
  await page.getByRole('link', { name: 'Workspace' }).click()
  await input(page).setInputFiles(await fixture())
  await button(page, 'Review export').click()
  await expect(page.getByText('Ready to download')).toBeVisible()
  const download = page.waitForEvent('download')
  await button(page, 'Download').click()
  await download
  await button(page, 'Continue editing').click()
  const before = await page.evaluate(async () => {
    const dbs = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : null
    const saved = await new Promise<unknown[]>((resolve, reject) => {
      const request = indexedDB.open('filekit-workflows')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const read = db.transaction('recipes', 'readonly').objectStore('recipes').getAll()
        read.onerror = () => { db.close(); reject(read.error) }
        read.onsuccess = () => { db.close(); resolve(read.result) }
      }
    })
    return { local: Object.entries(localStorage), session: Object.entries(sessionStorage),
      databases: dbs?.map((db) => db.name) ?? null, saved }
  })
  expect(before.local.map(([key]) => key).sort()).toEqual(['colourPreset', 'favorites', 'theme'])
  expect(before.session).toEqual([])
  if (before.databases) expect(before.databases).toEqual(['filekit-workflows'])
  expect(before.saved).toEqual([{ name: 'Synthetic workflow', version: 1, steps: [{ type: 'assemble' }] }])
  expect(JSON.stringify(before)).not.toContain(marker)
  expect(await cachePaths(page)).toEqual(inventory.filter((p) => p !== '/sw.js'))
  await button(page, 'Clear session').click()
  await page.getByRole('dialog').getByText('Clear session', { exact: true }).click()
  const urls = await page.evaluate(() => (window as unknown as { filekitTestUrls: { clicked: string[]; revoked: string[] } }).filekitTestUrls)
  expect(urls.clicked).toHaveLength(1)
  expect(urls.revoked).toContain(urls.clicked[0])
  await page.getByRole('link', { name: 'Workspace' }).click()
  await expect(page.getByText('Drop files here')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Drop files here')).toBeVisible()
  await page.getByRole('link', { name: 'Workflows' }).click()
  await expect(page.getByText('Synthetic workflow', { exact: true })).toBeVisible()
  expect(requests.length).toBeGreaterThan(0)
  for (const req of requests) {
    if (req.url.startsWith('blob:') || req.url.startsWith('data:')) continue
    const url = new URL(req.url)
    expect(url.origin).toBe('http://127.0.0.1:4173')
    expect(req.method).toBe('GET')
    expect(req.body).toBeNull()
    expect(url.search).toBe('')
    expect(['/','/favicon.ico', ...inventory]).toContain(url.pathname)
    expect(req.url).not.toContain(marker)
  }
})

test('denied local storage and IndexedDB do not prevent local workflow use', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Synthetic denial', 'QuotaExceededError') }
    IDBFactory.prototype.open = () => { throw new DOMException('Synthetic denial', 'SecurityError') }
  })
  await page.goto('/')
  await button(page, 'Appearance').click()
  await page.getByRole('menuitemradio', { name: 'Services Burgundy' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-preset', 'burgundy')
  await button(page, 'Appearance').click()
  await expect(page.getByText('Browser storage unavailable. Changes are temporary.')).toBeVisible()
  await page.keyboard.press('Escape')
  await button(page, 'Favorite Merge PDF').click()
  await expect(page.getByText('Favorites could not be saved. Changes are temporary.')).toBeVisible()
  await page.getByRole('link', { name: 'Workflows' }).click()
  await expect(page.getByText(/Browser storage is unavailable/)).toBeVisible()
  await button(page, 'New workflow').click()
  await page.getByLabel('Workflow name').fill('Temporary workflow')
  await button(page, 'Save workflow').click()
  await expect(page.getByText(/Could not save/)).toBeVisible()
  await button(page, 'Use now').click()
  await input(page).setInputFiles(await fixture())
  await button(page, 'Review export').click()
  await expect(page.getByText('Ready to download')).toBeVisible()
})

test('workflow rename rolls back after a storage failure and can be retried', async ({ page }) => {
  await page.goto('/')
  await saveWorkflow(page, 'Original workflow')
  await button(page, 'Edit Original workflow').click()
  await page.getByLabel('Workflow name').fill('Renamed workflow')
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.delete
    IDBObjectStore.prototype.delete = function (...args: Parameters<IDBObjectStore['delete']>) {
      if (this.name === 'recipes') throw new DOMException('Synthetic denial', 'QuotaExceededError')
      return original.apply(this, args)
    }
    Object.assign(window, { restoreFilekitDelete: () => { IDBObjectStore.prototype.delete = original } })
  })
  await button(page, 'Save workflow').click()
  await expect(page.getByText(/Could not save/)).toBeVisible()
  await page.evaluate(() => (window as unknown as { restoreFilekitDelete: () => void }).restoreFilekitDelete())
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.getByText('Original workflow', { exact: true })).toBeVisible()
  await expect(page.getByText('Renamed workflow', { exact: true })).toHaveCount(0)
  await button(page, 'Edit Original workflow').click()
  await page.getByLabel('Workflow name').fill('Renamed workflow')
  await button(page, 'Save workflow').click()
  await expect(page.getByText('Renamed workflow', { exact: true })).toBeVisible()
  await expect(page.getByText('Original workflow', { exact: true })).toHaveCount(0)
})

test('cancelling a dispatched PDF worker terminates it and preserves the workspace', async ({ page }) => {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage, terminate = Worker.prototype.terminate
    const held = new WeakSet<Worker>()
    const state = { held: 0, terminated: 0, block: true }
    Worker.prototype.postMessage = function (message: unknown, ...args: unknown[]) {
      if (state.block && message && typeof message === 'object' && 'session' in message && 'settings' in message) {
        held.add(this); state.held++; return
      }
      Reflect.apply(post, this, [message, ...args])
    }
    Worker.prototype.terminate = function () {
      if (held.has(this)) state.terminated++
      return terminate.call(this)
    }
    Object.assign(window, { filekitTestWorker: state })
  })
  await page.goto('/')
  await input(page).setInputFiles(await fixture())
  await expect(page.locator('.page-item')).toHaveCount(1)
  await button(page, 'Review export').click()
  const state = () => page.evaluate(() => (window as unknown as { filekitTestWorker: { held: number; terminated: number; block: boolean } }).filekitTestWorker)
  await expect.poll(async () => (await state()).held).toBe(1)
  await button(page, 'Cancel').click()
  await expect.poll(async () => (await state()).terminated).toBe(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.page-item')).toHaveCount(1)
  await page.evaluate(() => { (window as unknown as { filekitTestWorker: { block: boolean } }).filekitTestWorker.block = false })
  await button(page, 'Review export').click()
  await expect(page.getByText('Ready to download')).toBeVisible()
})

test('missing cache resource revokes readiness without clearing the document', async ({ page }) => {
  await page.goto('/')
  await ready(page)
  await input(page).setInputFiles(await fixture())
  await page.evaluate(async () => {
    const key = (await caches.keys()).find((name) => name.startsWith('filekit:'))!
    const cache = await caches.open(key)
    if (!(await cache.delete(new URL('filekit.svg', location.href)))) throw Error('Synthetic eviction did not occur')
    window.dispatchEvent(new Event('focus'))
  })
  await expect(button(page, 'Offline unavailable')).toBeVisible()
  await expect(page.locator('.page-item')).toHaveCount(1)
  await button(page, 'Review export').click()
  await expect(page.getByText('Ready to download')).toBeVisible()
})

const mime: Record<string,string> = {
  '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css',
  '.wasm':'application/wasm', '.json':'application/json', '.webmanifest':'application/manifest+json',
  '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2', '.txt':'text/plain',
}
async function serveBuild() {
  let revision = 1, fail = false, rejected = 0
  const server = createServer((req, res) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    res.setHeader('Cache-Control', 'no-store')
    if (pathname === '/probe') { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>Probe</title>'); return }
    const path = pathname === '/app/' ? '/index.html' : pathname.slice(4)
    if (!pathname.startsWith('/app/') || !inventory.includes(path)) { res.writeHead(404).end(); return }
    if (fail && path === '/filekit.svg') { rejected++; res.writeHead(503).end(); return }
    let body: Buffer | string = readFileSync(join('dist', path))
    if (revision === 2 && path === '/sw.js') body = body.toString().replace(/revision="[^"]+"/, 'revision="synthetic-update-2"')
    if (revision === 2 && path === '/index.html') body = body.toString() + '\n<!-- synthetic-update-2 -->'
    res.setHeader('Content-Type', mime[extname(path)] || 'application/octet-stream')
    res.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Test server did not bind')
  return { origin: 'http://127.0.0.1:' + address.port,
    update: () => { revision = 2 }, deny: () => { fail = true }, allow: () => { fail = false },
    rejected: () => rejected, close: () => { server.closeAllConnections(); server.close() } }
}

test('failed precache is not reported ready; a clean online revisit can recover', async ({ page }) => {
  const server = await serveBuild()
  server.deny()
  try {
    await page.goto(server.origin + '/app/')
    await expect.poll(server.rejected).toBeGreaterThan(0)
    await expect(button(page, 'Offline unavailable')).toBeVisible({ timeout: 30000 })
    await expect.poll(() => cachePaths(page)).toEqual([])
    server.allow()
    // Unregister the failed installation, as a fresh visit after clearing site data.
    await page.evaluate(async () => {
      for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister()
    })
    await page.reload()
    await ready(page)
    expect(await cachePaths(page)).toEqual(inventory.filter((p) => p !== '/sw.js').map(p => '/app' + p))
  } finally { server.close() }
})

test('a waiting update preserves open work and activates only after the controlled tab closes', async ({ page, context }) => {
  const server = await serveBuild()
  try {
    await page.goto(server.origin + '/app/')
    await ready(page)
    await input(page).setInputFiles(await fixture())
    await expect(page.locator('.page-item')).toHaveCount(1)
    server.update()
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      await registration!.update()
    })
    await expect.poll(() => page.evaluate(async () =>
      (await navigator.serviceWorker.getRegistration())?.waiting?.state,
    ), { timeout: 30000 }).toBe('installed')
    await expect(page.locator('.page-item')).toHaveCount(1)
    expect(await page.evaluate(async () => (await (await fetch('./index.html')).text()).includes('synthetic-update-2'))).toBe(false)
    await button(page, 'Review export').click()
    await expect(page.getByText('Ready to download')).toBeVisible()
    const probe = await context.newPage()
    await probe.goto(server.origin + '/probe')
    await page.close()
    await expect.poll(() => probe.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration('/app/')
      return !reg?.waiting && reg?.active?.state === 'activated' &&
        (await caches.keys()).filter(k => k.startsWith('filekit:')).length === 1
    }), { timeout: 30000 }).toBe(true)
    await probe.goto(server.origin + '/app/')
    await ready(probe)
    expect(await probe.evaluate(async () => (await (await fetch('./index.html')).text()).includes('synthetic-update-2'))).toBe(true)
    await context.setOffline(true)
    await probe.reload()
    await ready(probe)
    await input(probe).setInputFiles(await fixture())
    await button(probe, 'Review export').click()
    await expect(probe.getByText('Ready to download')).toBeVisible()
  } finally { server.close() }
})
