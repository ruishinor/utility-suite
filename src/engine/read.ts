import type { PDFDocumentProxy } from 'pdfjs-dist'
import { uid, dimensions, assertRasterBudget, type Page, type SourceFile, type Progress } from '../model'

const cache = new Map<Blob, Promise<PDFDocumentProxy>>()
function open(file: Blob) {
  const current = cache.get(file)
  if (current) return current
  const next = (async () => {
    const [pdf, worker, renderer] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      import('pdfjs-dist/build/pdf.renderer.min.mjs?url'),
    ])
    pdf.GlobalWorkerOptions.workerSrc = worker.default
    pdf.GlobalWorkerOptions.rendererSrc = renderer.default
    const root = new URL('./pdfjs/', document.baseURI).href
    const task = pdf.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: root + 'cmaps/',
      cMapPacked: true,
      standardFontDataUrl: root + 'standard_fonts/',
      wasmUrl: root + 'wasm/',
      iccUrl: root + 'iccs/',
      enableXfa: false,
      stopAtErrors: true,
      verbosity: 0,
    })
    try {
      return await task.promise
    } catch (e) {
      await task.destroy()
      throw e
    }
  })()
  cache.set(file, next)
  next.catch(() => {
    if (cache.get(file) === next) cache.delete(file)
  })
  return next
}
export function closePdf(file: Blob) {
  const task = cache.get(file)
  if (task) {
    cache.delete(file)
    void task.then((doc) => doc.loadingTask.destroy()).catch(() => {})
  }
}
export function release(keep: Blob[] = []) {
  for (const file of cache.keys()) if (!keep.includes(file)) closePdf(file)
}
export function identify(h: Uint8Array): SourceFile['kind'] {
  const s = String.fromCharCode(...h)
  if (s.startsWith('%PDF-')) return 'pdf'
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP' && s.slice(12, 16) === 'VP8X' && h[20] & 2)
    throw Error('Animated WebP cannot be converted without losing frames.')
  if (s.startsWith('\x89PNG\r\n\x1a\n')) return 'png'
  if (s.startsWith('\xff\xd8\xff')) return 'jpeg'
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'webp'
  if (s.slice(0, 1024).includes('%PDF-')) return 'pdf'
  throw Error('Unsupported format. Select a PDF, JPEG, PNG or WebP file.')
}
// PNG animation control is a chunk type, not a string anywhere in the file.
// A valid acTL chunk precedes the first IDAT; skip ancillary chunks without reading their payloads.
async function checkStillPng(file: Blob, signal: AbortSignal) {
  for (let offset = 8; offset + 12 <= file.size;) {
    signal.throwIfAborted()
    const header = new Uint8Array(await file.slice(offset, offset + 8).arrayBuffer())
    const length = new DataView(header.buffer).getUint32(0)
    const type = String.fromCharCode(...header.subarray(4))
    const end = offset + 12 + length
    if (length > 0x7fffffff || end > file.size) break
    if (type === 'acTL') throw Error('Animated PNG cannot be converted without losing frames.')
    if (type === 'IDAT') return
    if (type === 'IEND') break
    offset = end
  }
  throw Error('This PNG has an invalid chunk structure. Try saving a new copy.')
}
export async function inspect(file: File, signal: AbortSignal, progress: Progress) {
  const kind = identify(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
  if (kind === 'png') await checkStillPng(file, signal)
  const source: SourceFile = { id: uid(), file, kind, count: 1, properties: {}, risks: [] }
  const pages: Page[] = []
  const base = { source: source.id, rotation: 0, crop: 0, paper: 'original' as const }
  if (kind === 'pdf') {
    signal.throwIfAborted()
    const cancel = () => closePdf(file)
    signal.addEventListener('abort', cancel, { once: true })
    try {
      const doc = await open(file)
      signal.throwIfAborted()
      const { info, metadata } = await doc.getMetadata()
      const data = info as Record<string, unknown>
      if (data.EncryptFilterName) throw Error('Encrypted')
      const tags = await doc.getMarkInfo()
      const outline = await doc.getOutline()
      if (tags?.Marked) source.risks.push('Page changes may affect accessibility tags.')
      if (outline?.length) source.risks.push('Reassembling pages can remove bookmarks.')
      if (data.IsSignaturesPresent)
        source.blocked = 'This PDF contains signatures. Export could invalidate them.'
      else if (data.IsAcroFormPresent || data.IsXFAPresent)
        source.blocked =
          'This PDF contains an interactive form. Save a completed, flattened copy before editing.'
      if (await doc.hasJSActions())
        source.blocked ??= 'This document has scripted actions. Only inspection is supported.'
      source.count = doc.numPages
      source.properties = {
        Format: 'PDF ' + (data.PDFFormatVersion ?? ''),
        Pages: String(doc.numPages),
        'Tagged structure': tags?.Marked ? 'Detected' : 'Not detected',
        'XMP metadata': metadata ? 'Detected' : 'Not detected',
      }
      for (const key of [
        'Title',
        'Author',
        'Subject',
        'Creator',
        'Producer',
        'Keywords',
        'CreationDate',
        'ModDate',
      ]) {
        if (data[key]) source.properties[key] = String(data[key]).slice(0, 500)
      }
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted()
        progress('Inspecting page ' + i + ' of ' + doc.numPages, Math.round((i / doc.numPages) * 100))
        const page = await doc.getPage(i),
          view = page.getViewport({ scale: 1 })
        const text = (await page.getTextContent()).items.some((item) => 'str' in item && item.str.trim())
        const annotations = await page.getAnnotations()
        if (annotations.some((a: { subtype: string }) => a.subtype === 'Widget'))
          source.blocked ??= 'Interactive fields detected. Only inspection is supported.'
        if (annotations.length && !source.risks.some((r) => r.includes('annotations')))
          source.risks.push('Links or annotations may change when reorganizing or fitting pages.')
        pages.push({ ...base, id: uid(), index: i, width: view.width, height: view.height, text })
        page.cleanup()
      }
      source.properties['Selectable text'] =
        pages.filter((p) => p.text).length + ' of ' + pages.length + ' pages'
      source.properties['Page sizes'] = [
        ...new Set(pages.map((p) => Math.round(p.width) + ' × ' + Math.round(p.height) + ' pt')),
      ]
        .slice(0, 8)
        .join(', ')
    } catch (e) {
      cancel()
      if (signal.aborted) signal.throwIfAborted()
      if (e instanceof Error && (e.name === 'PasswordException' || e.message === 'Encrypted'))
        throw Error('Password-protected PDFs cannot be opened. Select an unencrypted copy.')
      throw Error('This PDF could not be inspected. It may be damaged or unsupported.')
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  } else {
    const img = await createImageBitmap(file).catch(() => {
      throw Error('This image could not be decoded. Try saving a new copy.')
    })
    const { width, height } = img
    img.close()
    pages.push({ ...base, id: uid(), index: 1, width, height })
    source.properties = { Format: kind.toUpperCase(), Dimensions: width + ' × ' + height + ' px' }
  }
  return { source, pages }
}
export async function paint(
  file: Blob,
  p: Page,
  canvas: HTMLCanvasElement,
  edge: number,
  signal: AbortSignal,
  image = false,
) {
  const dims = dimensions(p)
  const scale = edge / Math.max(dims.width, dims.height)
  assertRasterBudget(dims.width * scale, dims.height * scale)
  assertRasterBudget(Math.max(1, Math.round(dims.width * scale)), Math.max(1, Math.round(dims.height * scale)))
  const cropped = { ...p, paper: 'original' as const }
  const inner = dimensions(cropped)
  const ratio = Math.min(dims.width / inner.width, dims.height / inner.height) * scale
  const x = (dims.width * scale - inner.width * ratio) / 2,
    y = (dims.height * scale - inner.height * ratio) / 2
  canvas.width = Math.max(1, Math.round(dims.width * scale))
  canvas.height = Math.max(1, Math.round(dims.height * scale))
  const ctx = canvas.getContext('2d')!
  if (image) {
    const img = await createImageBitmap(file)
    try {
      signal.throwIfAborted()
      if (p.paper !== 'original') {
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      }
      ctx.save()
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.rotate((p.rotation * Math.PI) / 180)
      const pad = p.crop / 100
      ctx.imageSmoothingQuality = 'high'
      const w = img.width * (1 - pad * 2),
        h = img.height * (1 - pad * 2)
      ctx.drawImage(
        img,
        img.width * pad,
        img.height * pad,
        w,
        h,
        (-w * ratio) / 2,
        (-h * ratio) / 2,
        w * ratio,
        h * ratio,
      )
      ctx.restore()
    } finally {
      img.close()
    }
  } else {
    const doc = await open(file),
      page = await doc.getPage(p.index)
    signal.throwIfAborted()
    const view = page.getViewport({ scale: ratio, rotation: (page.rotate + p.rotation) % 360 })
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, inner.width * ratio, inner.height * ratio)
    ctx.clip()
    const task = page.render({
      canvas,
      viewport: view,
      transform: [1, 0, 0, 1, (canvas.width - view.width) / 2, (canvas.height - view.height) / 2],
    })
    const cancel = () => task.cancel()
    signal.addEventListener('abort', cancel, { once: true })
    try {
      await task.promise
    } finally {
      signal.removeEventListener('abort', cancel)
      ctx.restore()
      page.cleanup()
    }
  }
}
export async function checkOutput(blob: Blob, expected: Page[], signal: AbortSignal) {
  const doc = await open(blob)
  if (doc.numPages !== expected.length) throw Error('The result has an unexpected page count.')
  for (let i = 0; i < expected.length; i++) {
    signal.throwIfAborted()
    const p = expected[i],
      page = await doc.getPage(i + 1),
      view = page.getViewport({ scale: 1 })
    const { width, height } = dimensions(p)
    if (Math.abs(view.width - width) > 1 || Math.abs(view.height - height) > 1)
      throw Error('The page size changed unexpectedly. Export stopped.')
    if (p.text && !(await page.getTextContent()).items.some((t) => 'str' in t && t.str.trim()))
      throw Error('Text was lost. Export stopped.')
    page.cleanup()
  }
}
export async function outputPage(blob: Blob, index: number) {
  const base = { id: uid(), index, source: 'result', crop: 0, paper: 'original' as const, rotation: 0 }
  if (blob.type === 'application/pdf') {
    const doc = await open(blob),
      pg = await doc.getPage(index),
      v = pg.getViewport({ scale: 1 })
    return { ...base, width: v.width, height: v.height }
  }
  const img = await createImageBitmap(blob)
  const p = { ...base, width: img.width, height: img.height }
  img.close()
  return p
}
