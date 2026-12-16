import { writeFileSync } from 'node:fs'
import './check-dist.mjs'
import { buildInventory, serviceWorker } from './release-build.mjs'
const { worker } = serviceWorker(buildInventory())
writeFileSync('dist/sw.js', worker)
