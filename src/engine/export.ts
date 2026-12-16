import {
  dimensions,
  pageGroups,
  settingsSchema,
  stem,
  warnings,
  type Page,
  type Settings,
  type ProcessingJob,
  type Member,
  type Output,
  type Progress,
} from '../model'
import { paint, checkOutput, closePdf } from './read'
function workerJob(
  task: ProcessingJob | { zip: Record<string, Blob> },
  signal: AbortSignal,
  progress: Progress,
) {
  signal.throwIfAborted()
  return new Promise<{ blob: Blob; originalSize: number }>((resolve, reject) => {
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      signal.removeEventListener('abort', stop)
      worker.terminate()
    }
    const stop = () => {
      finish()
      reject(signal.reason)
    }
    signal.addEventListener('abort', stop, { once: true })
    worker.onmessage = ({ data }) => {
      if (data.step) {
        progress(data.step, 65)
        return
      }
      finish()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    worker.onerror = () => {
      finish()
      reject(Error('The local engine stopped. Try fewer pages or reload the app.'))
    }
    worker.onmessageerror = () => {
      finish()
      reject(Error('The local engine returned an unreadable result. Try again.'))
    }
    try {
      worker.postMessage(task)
    } catch (error) {
      finish()
      reject(error)
    }
  })
}
async function imageOutput(job: ProcessingJob, p: Page, signal: AbortSignal) {
  const s = job.settings,
    source = job.session.sources.find((src) => src.id === p.source)!
  const image = source.kind !== 'pdf'
  const { width, height } = dimensions(p)
  const full = Math.max(width, height) * (image ? 1 : s.dpi / 72)
  const c = document.createElement('canvas')
  try {
    await paint(source.file, p, c, s.maxEdge ? Math.min(s.maxEdge, full) : full, signal, image)
    const type = 'image/' + s.format
    if (s.format === 'jpeg') {
      const ctx = c.getContext('2d')!
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, c.width, c.height)
    }
    let best: Blob | undefined
    const qualities =
      s.quality === 'high'
        ? [0.98, 0.94, 0.9, 0.86, 0.8]
        : s.quality === 'balanced'
          ? [0.94, 0.88, 0.82, 0.75, 0.65, 0.55]
          : [0.86, 0.72, 0.58, 0.44, 0.3, 0.2]
    for (const quality of s.compress ? qualities : [0.94]) {
      signal.throwIfAborted()
      const blob = await new Promise<Blob>((resolve, reject) =>
        c.toBlob(
          (b) =>
            b && b.type === type
              ? resolve(b)
              : reject(Error('This format cannot be written here. Try PNG or JPEG.')),
          type,
          quality,
        ),
      )
      if (!best || blob.size < best.size) best = blob
      if (best.size <= s.target * 1e6) break
    }
    const decoded = await createImageBitmap(best!)
    if (decoded.width !== c.width || decoded.height !== c.height)
      throw Error('Image dimensions could not be verified.')
    decoded.close()
    return { blob: best!, originalSize: source.file.size }
  } finally {
    c.width = c.height = 1
  }
}
export function validate(job: ProcessingJob) {
  const s = job.settings
  if (!settingsSchema.safeParse(s).success) throw Error('Check the target size and resolution settings.')
  const blocked = job.session.sources.find(
    (f) => f.blocked && job.session.pages.some((p) => p.source === f.id),
  )
  if (blocked) throw Error(blocked.blocked)
  if (
    s.format === 'pdf' &&
    job.session.pages.some(
      (p) =>
        p.paper !== 'original' &&
        job.session.sources.find((f) => f.id === p.source)?.risks.some((r) => r.includes('annotations')),
    )
  )
    throw Error('Pages with annotations cannot be fitted safely. Keep the original paper size.')
  const groups = pageGroups(job.session.pages, s)
  return s.format === 'pdf' ? groups : groups.flat().map((p) => [p])
}
export async function runJob(
  job: ProcessingJob,
  signal: AbortSignal,
  progress: Progress,
): Promise<Output> {
  const { settings: s, session } = job
  const groups = validate(job)
  const outputs: Record<string, Blob> = {}
  let unmet = false
  const members: Member[] = []
  const base = stem(job.name || 'FileKit')
  const ext = s.format === 'jpeg' ? 'jpg' : s.format
  for (const [i, pages] of groups.entries()) {
    signal.throwIfAborted()
    progress('Preparing ' + (i + 1) + ' of ' + groups.length, Math.round(5 + (i / groups.length) * 85))
    const out =
      s.format === 'pdf'
        ? await workerJob({ ...job, session: { ...session, pages } }, signal, progress)
        : await imageOutput(job, pages[0], signal)
    signal.throwIfAborted()
    if (s.format === 'pdf') {
      progress('Verifying document', 90)
      try {
        await checkOutput(out.blob, pages, signal)
      } finally {
        if (groups.length > 1) closePdf(out.blob)
      }
    }

    if (s.compress && out.blob.size > s.target * 1e6) unmet = true
    const name = base + (groups.length === 1 ? '' : '-' + String(i + 1).padStart(3, '0')) + '.' + ext
    outputs[name] = out.blob
    members.push({ ...out, name, pages })
  }
  const zip = groups.length > 1
  const blob = zip
    ? (await workerJob({ zip: outputs }, signal, progress)).blob
    : Object.values(outputs)[0]
  signal.throwIfAborted()
  return {
    blob,
    name: base + '.' + (zip ? 'zip' : ext),
    count: groups.length,
    members,
    unmet,
    notes: warnings(session, s),
  }
}
