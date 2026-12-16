import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function inventory(root, relative = '') {
  return readdirSync(join(root, relative), { withFileTypes: true }).flatMap((entry) => {
    const path = join(relative, entry.name)
    if (entry.isDirectory()) return inventory(root, path)
    if (!entry.isFile()) throw Error('Unexpected non-file build resource.')
    return [path]
  }).sort()
}
const staticFiles = ['filekit.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']
const expected = new Set([...staticFiles, 'index.html', 'NOTICE.txt', 'assets', 'pdfjs'])
const actual = readdirSync('dist').filter((name) => name !== 'sw.js')
if (actual.some((name) => !expected.has(name)) || actual.length !== expected.size)
  throw Error('Unexpected top-level build resources. Review publication inputs privately.')
for (const name of staticFiles)
  if (!readFileSync(join('dist', name)).equals(readFileSync(join('public', name))))
    throw Error('Static build resource differs from its source.')
const packageRoot = 'node_modules/pdfjs-dist'
const buildRoot = 'dist/pdfjs'
const required = ['cmaps', 'standard_fonts', 'wasm', 'iccs'].flatMap((dir) =>
  inventory(packageRoot, dir),
).sort()
const resources = inventory(buildRoot)
if (JSON.stringify(resources) !== JSON.stringify(required))
  throw Error('Unexpected PDF engine build resources. Review publication inputs privately.')
for (const path of required)
  if (!readFileSync(join(buildRoot, path)).equals(readFileSync(join(packageRoot, path))))
    throw Error('PDF engine build resource differs from its pinned dependency.')
const assets = inventory('dist/assets')
if (!assets.length || assets.some(path => !/^[a-zA-Z0-9_.-]+$/.test(path) || !/\.(?:js|mjs|css|wasm|woff2?|ttf|otf|png|svg|webp|jpg|jpeg)$/i.test(path)))
  throw Error('Unexpected generated application asset. Review build inputs privately.')
const html = readFileSync('dist/index.html', 'utf8')
if (!/<meta\s+name="robots"\s+content="noindex, follow"\s*\/?\s*>/i.test(html))
  throw Error('Prelaunch index policy missing. Review launch authorization before changing it.')
if (/<link\b[^>]*\brel=["']canonical["']/i.test(html))
  throw Error('Canonical domain is not yet approved.')
