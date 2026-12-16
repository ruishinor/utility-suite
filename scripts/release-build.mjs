import { readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

export function buildInventory(root = 'dist', relative = '') {
  return readdirSync(join(root, relative), { withFileTypes: true }).flatMap(entry => {
    const path = relative ? relative + '/' + entry.name : entry.name
    if (!/^[A-Za-z0-9_.-]+$/.test(entry.name)) throw Error('Unexpected build resource name.')
    if (entry.isDirectory()) return buildInventory(root, path)
    if (!entry.isFile()) throw Error('Unexpected non-file build resource.')
    return [{ path, data: readFileSync(join(root, path)) }]
  }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
}

// Keep worker generation and release validation on the same revision contract.
export function serviceWorker(inventory, body = readFileSync('scripts/worker.js', 'utf8')) {
  const files = inventory.filter(file => file.path !== 'sw.js')
  const hash = createHash('sha256')
  for (const file of files) hash.update('/' + file.path).update(file.data)
  const revision = hash.update(body).digest('hex').slice(0, 16)
  const worker = 'const revision="' + revision + '", files=' + JSON.stringify(files.map(file => './' + file.path)) + ';\n' + body
  return { revision, worker }
}
export const sha256 = data => createHash('sha256').update(data).digest('hex')
