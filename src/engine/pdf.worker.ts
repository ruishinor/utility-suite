import {
  PDFDocument,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
} from 'pdf-lib'
import { zipSync } from 'fflate'
import create from '../../vendor/qpdf.mjs'
import wasm from '../../vendor/qpdf.wasm?url'
import type { Page, ProcessingJob, Settings, SourceFile } from '../model'
import { dimensions, assertRasterBudget, RASTER_LIMIT_MESSAGE } from '../model'

type Bytes = Uint8Array<ArrayBuffer>
const asBytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer())
// Isolate the virtual filesystem and qpdf's process globals on every invocation.
async function run(inputs: Map<string, Bytes>, args: string[]) {
  const mod = await create({
    noInitialRun: true,
    locateFile: () => wasm,
    print: () => {},
    printErr: () => {},
  })
  for (const [key, bytes] of inputs) mod.FS.writeFile(key, bytes)
  const status = mod.callMain([...args, '/out.pdf'])
  if (status !== 0)
    throw Error(
      'The PDF engine found a structural issue. Try opening the original in a PDF reader and saving a fresh copy.',
    )
  return mod.FS.readFile('/out.pdf')
}
async function imagePdf(source: SourceFile, remove: boolean) {
  const img = await createImageBitmap(source.file)
  try {
    const doc = await PDFDocument.create({ updateMetadata: false })
    const page = doc.addPage([img.width, img.height])
    let bytes = await asBytes(source.file)
    const jpg = source.kind === 'jpeg'
    const header = new TextDecoder('latin1').decode(bytes.subarray(0, 65536))
    if (remove || source.kind === 'webp' || header.includes('Exif') || header.includes('eXIf')) {
      assertRasterBudget(img.width, img.height)
      const canvas = new OffscreenCanvas(img.width, img.height)
      canvas.getContext('2d')!.drawImage(img, 0, 0)
      bytes = await asBytes(
        await canvas.convertToBlob({ type: jpg ? 'image/jpeg' : 'image/png', quality: 0.98 }),
      )
      canvas.width = 1
    }
    const asset = await (jpg ? doc.embedJpg(bytes) : doc.embedPng(bytes))
    page.drawImage(asset, { x: 0, y: 0, width: img.width, height: img.height })
    return new Uint8Array(await doc.save())
  } finally {
    img.close()
  }
}
async function pageGeometry(input: Bytes, pages: Page[]) {
  const doc = await PDFDocument.load(input, { updateMetadata: false, throwOnInvalidObject: true })
  for (const [i, p] of pages.entries()) {
    const page = doc.getPage(i)
    if (p.rotation) page.setRotation(degrees((page.getRotation().angle + p.rotation) % 360))
    if (!p.crop && p.paper === 'original') continue
    const box = page.getCropBox()
    const dx = (box.width * p.crop) / 100,
      dy = (box.height * p.crop) / 100
    const w = box.width - dx * 2,
      h = box.height - dy * 2
    if (p.paper === 'original') {
      page.setCropBox(box.x + dx, box.y + dy, w, h)
      continue
    }
    const target = dimensions(p),
      flip = page.getRotation().angle % 180 !== 0
    const width = flip ? target.height : target.width,
      height = flip ? target.width : target.height
    const scale = Math.min(width / w, height / h)
    // Fit the visible area. Clip before scaling so hidden margins stay hidden.
    const start = doc.context.register(
      doc.context.contentStream([
        pushGraphicsState(),
        rectangle(box.x + dx, box.y + dy, w, h),
        clip(),
        endPath(),
      ]),
    )
    const end = doc.context.register(doc.context.contentStream([popGraphicsState()]))
    page.node.normalize()
    page.node.wrapContentStreams(start, end)
    page.scaleContent(scale, scale)
    page.translateContent(
      (width - w * scale) / 2 - (box.x + dx) * scale,
      (height - h * scale) / 2 - (box.y + dy) * scale,
    )
    page.setMediaBox(0, 0, width, height)
    page.setCropBox(0, 0, width, height)
  }
  return new Uint8Array(await doc.save({ updateFieldAppearances: false }))
}
async function optimize(original: Bytes, s: Settings) {
  const limit = s.target * 1e6
  if (original.length <= limit) return original
  let best = original
  const levels =
    s.quality === 'high'
      ? [94, 88, 82, 76]
      : s.quality === 'balanced'
        ? [92, 84, 75, 65, 55]
        : [85, 70, 55, 40, 25]
  for (const level of [0, ...levels]) {
    self.postMessage({
      step: level ? 'Checking image quality ' + level + '%' : 'Trying lossless compression',
    })
    const args = ['/in.pdf', '--object-streams=generate', '--recompress-flate', '--compression-level=9']
    if (level) args.push('--optimize-images', '--jpeg-quality=' + level)
    const candidate = await run(new Map([['/in.pdf', original]]), args)
    if (candidate.byteLength < best.byteLength) best = candidate
    if (best.byteLength <= limit) break
  }
  return best
}
async function assemble({ session, settings: s }: ProcessingJob) {
  const { pages, sources } = session
  const inputs = new Map<string, Bytes>()
  const order: string[] = []
  const active = sources.filter((src) => pages.some((p) => p.source === src.id))
  for (const [i, source] of active.entries()) {
    inputs.set(
      '/' + i + '.pdf',
      source.kind === 'pdf' ? await asBytes(source.file) : await imagePdf(source, s.remove),
    )
  }
  for (const p of pages)
    order.push('/' + active.findIndex((src) => src.id === p.source) + '.pdf', String(p.index))
  const intact =
    active.length === 1 && pages.length === active[0].count && pages.every((p, i) => p.index === i + 1)
  let data = intact ? inputs.get('/0.pdf')! : await run(inputs, ['--empty', '--pages', ...order, '--'])
  inputs.clear()
  if (pages.some((p) => p.rotation || p.crop || p.paper !== 'original'))
    data = await pageGeometry(data, pages)
  if (s.remove)
    data = await run(new Map([['/in.pdf', data]]), ['/in.pdf', '--remove-info', '--remove-metadata'])
  const originalSize = data.byteLength
  if (s.compress) data = await optimize(data, s)
  return { blob: new Blob([data], { type: 'application/pdf' }), originalSize }
}
self.onmessage = async (event: MessageEvent<ProcessingJob | { zip: Record<string, Blob> }>) => {
  try {
    const input = event.data
    if ('zip' in input) {
      const entries: Record<string, Bytes> = {}
      for (const [name, blob] of Object.entries(input.zip)) entries[name] = await asBytes(blob)
      const data = new Uint8Array(zipSync(entries, { level: 0 }))
      self.postMessage({ blob: new Blob([data], { type: 'application/zip' }) })
    } else self.postMessage(await assemble(input))
  } catch (e) {
    const message =
      e instanceof Error && (e.message.startsWith('The PDF engine') || e.message === RASTER_LIMIT_MESSAGE)
        ? e.message
        : 'Could not prepare this document. Check its format or try a smaller batch.'
    self.postMessage({ error: message })
  }
}
