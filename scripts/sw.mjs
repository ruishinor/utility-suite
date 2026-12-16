import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import './check-dist.mjs'
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile() && x.name !== 'sw.js')
  .map((x) => x.parentPath.slice(4) + '/' + x.name)
  .sort()
const hash = createHash('sha256')
for (const f of files) hash.update(f).update(readFileSync('dist' + f))
const body = readFileSync('scripts/worker.js', 'utf8')
const revision = hash.update(body).digest('hex').slice(0, 16)
writeFileSync(
  'dist/sw.js',
  'const revision="' + revision + '", files=' + JSON.stringify(files.map((f) => '.' + f)) + ';\n' + body,
)
