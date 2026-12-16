import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8')
const notices = [
  'FileKit. Licensed under Apache-2.0.',
  read('LICENSE'),
  'This software is based in part on the work of the Independent JPEG Group.',
  ...['QPDF-NOTICE.md', 'EMSCRIPTEN-LICENSE', 'IJG-NOTICE', 'ZLIB-LICENSE'].map(
    (f) => 'vendor/' + f + '\n' + read('vendor/' + f),
  ),
]
const lock = JSON.parse(read('package-lock.json'))
const included = new Set()
for (const [directory, entry] of Object.entries(lock.packages)) {
  if (!directory || entry.dev || entry.optional) continue
  const name = directory.split('node_modules/').at(-1) + '@' + entry.version
  if (included.has(name)) continue
  included.add(name)
  const file = readdirSync(directory).find((f) => /^licen[cs]e(\.|$)/i.test(f))
  if (!file) throw Error('Missing license for ' + name)
  notices.push(name + '\n' + read(directory + '/' + file))
}
writeFileSync('dist/NOTICE.txt', notices.join('\n\n----------------\n\n'))
