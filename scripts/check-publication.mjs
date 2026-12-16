import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

// Path-level defense only. Content review before publication is still necessary.
const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
}).split('\0').filter(Boolean)
const restricted = /(^|\/)(research|private|confidential|internal|audits|evidence|transcripts)(\/|$)/i
const generated = /^(?:dist|release-output|node_modules|test-results|playwright-report|coverage)\//i
const screenshots = new Set(['docs/screenshots/desktop.png', 'docs/screenshots/mobile.png', 'docs/screenshots/workspace.png'])
const staticFiles = new Set(['filekit.svg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest', 'pdfjs'])
if (
  paths.some((path) => restricted.test(path) || generated.test(path) || (path.startsWith('docs/') && !screenshots.has(path))) ||
  readdirSync('public').some((name) => !staticFiles.has(name)) ||
  paths.some((path) => path.startsWith('public/') && !['public/filekit.svg', 'public/icon-192.png', 'public/icon-512.png', 'public/manifest.webmanifest'].includes(path))
) {
  console.error('Publication preflight failed. Review local paths and public assets privately before publishing.')
  process.exitCode = 1
}
