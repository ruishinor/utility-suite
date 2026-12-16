import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, lstatSync, existsSync } from 'node:fs'
import { zipSync, unzipSync } from 'fflate'
import { buildInventory, serviceWorker, sha256 } from './release-build.mjs'

const git = args => execFileSync('git', args, { encoding: 'utf8' }).trim()
if (git(['status', '--porcelain', '--untracked-files=normal']))
  throw Error('Release packaging requires a clean source checkout.')
const commit = git(['rev-parse', 'HEAD'])
// npm supplies its CLI path on each supported platform. A direct script invocation
// cannot relabel a stale distribution or bypass the fresh build.
const npm = process.env.npm_execpath
if (!npm) throw Error('Run npm run release:package from a clean checkout.')
for (const task of ['check:publication', 'build'])
  execFileSync(process.execPath, [npm, 'run', task], { stdio: 'inherit' })
if (git(['status', '--porcelain', '--untracked-files=normal']) || git(['rev-parse', 'HEAD']) !== commit)
  throw Error('Source checkout changed during the build. Rebuild from a clean revision.')
await import('./check-dist.mjs')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version) ||
    lock.version !== version || lock.packages[''].version !== version)
  throw Error('Package and lockfile versions must match.')
const inventory = buildInventory()
const { worker, revision } = serviceWorker(inventory)
const actual = inventory.find(file => file.path === 'sw.js')
if (!actual || !actual.data.equals(Buffer.from(worker)))
  throw Error('Service worker does not match the complete build inventory. Rebuild before packaging.')
const root = 'release-output'
if (existsSync(root) && !lstatSync(root).isDirectory())
  throw Error('Release output must be a local directory.')
mkdirSync(root, { recursive: true })
const base = 'filekit-' + version + '-' + commit.slice(0, 12)
// Fixed ZIP timestamp for this input set; the package itself does not imply a release.
const files = Object.fromEntries(inventory.map(file => [file.path, file.data]))
const archive = zipSync(files, { level: 6, mtime: new Date(2024, 0, 1) })
const unpacked = unzipSync(archive)
if (Object.keys(unpacked).length !== inventory.length ||
    inventory.some(file => !Object.hasOwn(unpacked, file.path) || !file.data.equals(Buffer.from(unpacked[file.path]))))
  throw Error('Release archive round-trip verification failed.')
const manifest = {
  version, commit, revision, archive: base + '.zip',
  archiveBytes: archive.length, archiveSha256: sha256(archive),
  files: inventory.map(file => ({ path: file.path, bytes: file.data.length, sha256: sha256(file.data) })),
}
for (const [name, data] of [[base + '.zip', archive], [base + '.json', JSON.stringify(manifest, null, 2) + '\n']]) {
  const path = root + '/' + name
  // Do not follow a planted symlink or overwrite an existing release candidate.
  writeFileSync(path, data, { flag: 'wx' })
}
console.log('Verified local release package:', version, commit, revision, inventory.length + ' files', archive.length + ' bytes')
