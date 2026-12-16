import { z } from 'zod'
export type SourceFile = {
  id: string
  file: File
  kind: 'pdf' | 'jpeg' | 'webp' | 'png'
  count: number
  properties: Record<string, string>
  risks: string[]
  blocked?: string
}
export type Page = {
  id: string
  source: string
  index: number
  width: number
  height: number
  rotation: number
  crop: number
  paper: 'original' | 'a4' | 'letter'
  text?: boolean
}
export type DocumentSession = { sources: SourceFile[]; pages: Page[] }
export type Member = { blob: Blob; name: string; pages: Page[]; originalSize: number }
export type Output = {
  blob: Blob
  name: string
  count: number
  members: Member[]
  unmet: boolean
  notes: string[]
}
export const RASTER_LIMIT_MESSAGE = 'This page needs too much memory. Reduce the output resolution.'
export function assertRasterBudget(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width * height > 48e6)
    throw Error(RASTER_LIMIT_MESSAGE)
}
export const uid = () => crypto.randomUUID()
export const bytes = (size: number) =>
  size >= 1e6
    ? Number((size / 1e6).toFixed(2)) + ' MB'
    : size >= 1e3
      ? Number((size / 1e3).toFixed(1)) + ' KB'
      : size + ' B'
export const stem = (s: string) =>
  s
    .replace(/\.[^.]*$/, '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '_')
    .slice(0, 90)
    .trim() || 'FileKit'
export const settingsSchema = z.object({
  format: z.enum(['pdf', 'jpeg', 'png', 'webp']),
  split: z.enum(['none', 'every', 'groups']),
  ranges: z.string(),
  target: z.number().positive(),
  compress: z.boolean(),
  quality: z.enum(['high', 'balanced', 'small']),
  remove: z.boolean(),
  maxEdge: z.number().int().min(0).max(16000),
  dpi: z.number().min(36).max(600),
})
export type Settings = z.infer<typeof settingsSchema>
export const defaults: Settings = {
  format: 'pdf',
  split: 'none',
  ranges: '',
  target: 5,
  compress: false,
  quality: 'balanced',
  remove: false,
  maxEdge: 0,
  dpi: 144,
}
export type ProcessingJob = { session: DocumentSession; settings: Settings; name: string }
export type Progress = (message: string, percent: number) => void

export function pageGroups(pages: Page[], settings: Settings) {
  const { split, ranges } = settings
  if (!pages.length) throw Error('Add at least one page.')
  if (split === 'every') return pages.map((page) => [page])
  if (!ranges.trim() && split === 'none') return [pages]
  const groups = ranges.split(';').map((group) =>
    group.split(',').flatMap((part) => {
      const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part)
      if (!match) throw Error('Enter page numbers or ranges, for example 1, 3-5.')
      const from = Number(match[1]),
        to = Number(match[2] ?? from)
      if (from < 1 || from > to || to > pages.length)
        throw Error('Use increasing page ranges between 1 and ' + pages.length + '.')
      return pages.slice(from - 1, to)
    }),
  )
  return split === 'groups' ? groups : [groups.flat()]
}
// Shared grouping contract for the UI and processing engine.
export function outputGroups(pages: Page[], settings: Settings) {
  const groups = pageGroups(pages, settings)
  return settings.format === 'pdf' ? groups : groups.flat().map((page) => [page])
}
export function describeExport(pages: Page[], settings: Settings) {
  try {
    const groups = outputGroups(pages, settings)
    return { groups, count: groups.length, pageCount: groups.reduce((n, group) => n + group.length, 0), error: '' }
  } catch (error) {
    return { groups: [], count: 0, pageCount: 0, error: error instanceof Error ? error.message : 'Check the page range.' }
  }
}
// Recovery from an unmet PDF size target must preserve the selected content,
// order, repeated pages and all other export settings.
export function splitForRetry(pages: Page[], settings: Settings): Settings {
  const positions = new Map(pages.map((page, index) => [page.id, index + 1]))
  const order = pageGroups(pages, settings).flat().map((page) => positions.get(page.id)!)
  const allInOrder = order.length === pages.length && order.every((position, index) => position === index + 1)
  return { ...settings, split: allInOrder ? 'every' : 'groups', ranges: allInOrder ? '' : order.join(';') }
}
export function originalPage(page: Page): Page {
  return { ...page, rotation: 0, crop: 0, paper: 'original' }
}
export function dimensions(p: Page) {
  const w = p.width * (1 - p.crop / 50),
    h = p.height * (1 - p.crop / 50)
  const landscape = p.rotation % 180 !== 0
  const width = landscape ? h : w,
    height = landscape ? w : h
  if (p.paper === 'original') return { width, height }
  const [a, b] = p.paper === 'a4' ? [595.28, 841.89] : [612, 792]
  return width > height ? { width: b, height: a } : { width: a, height: b }
}
export function move(pages: Page[], from: number, to: number) {
  if (from < 0 || from >= pages.length || to < 0 || to >= pages.length) return pages
  const copy = [...pages]
  copy.splice(to, 0, ...copy.splice(from, 1))
  return copy
}
export function editPages(
  pages: Page[],
  ids: string[],
  action: 'rotate' | 'duplicate' | 'delete' | Partial<Pick<Page, 'crop' | 'paper'>>,
): Page[] {
  return pages.flatMap((p) => {
    if (!ids.includes(p.id)) return [p]
    if (action === 'delete') return []
    if (action === 'duplicate') return [p, { ...p, id: uid() }]
    if (action === 'rotate') return [{ ...p, rotation: (p.rotation + 90) % 360 }]
    return [{ ...p, ...action }]
  })
}
const stepSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('assemble') }),
  z.strictObject({ type: z.literal('rotate') }),
  z.strictObject({ type: z.literal('reverse') }),
  z.strictObject({ type: z.literal('paper'), paper: z.enum(['a4', 'letter']) }),
  z.strictObject({ type: z.literal('metadata') }),
  z.strictObject({ type: z.literal('resize'), edge: z.number().int().min(1).max(16000) }),
  z.strictObject({ type: z.literal('images'), format: z.enum(['jpeg', 'png', 'webp']) }),
  z.strictObject({ type: z.literal('compress'), mb: z.number().positive().max(100000) }),
])
export const workflowSchema = z
  .strictObject({
    version: z.literal(1),
    name: z.string().trim().min(1).max(90),
    steps: z.array(stepSchema).min(1),
  })
  .superRefine(({ steps }, ctx) => {
    const invalid = (message: string) => ctx.addIssue({ code: 'custom', message })
    const types = steps.map((s) => s.type)
    if (types.includes('images') && types.includes('assemble'))
      invalid('Choose one output type, images or a single PDF.')
    if (types.includes('resize') && !types.includes('images'))
      invalid('Resize requires an image output step.')
    if (steps.some((s) => s.type === 'images' && s.format === 'png') && types.includes('compress'))
      invalid('Choose JPEG or WebP for target compression.')
    if (types.includes('compress') && types.indexOf('compress') !== steps.length - 1)
      invalid('Put compression last.')
    if (types.some((s, i) => s !== 'rotate' && types.indexOf(s) !== i))
      invalid('Remove duplicate steps.')
  })
export type WorkflowDefinition = z.infer<typeof workflowSchema>
export type Step = WorkflowDefinition['steps'][number]
export const stepChoices: Step[] = [
  { type: 'assemble' },
  { type: 'rotate' },
  { type: 'reverse' },
  { type: 'paper', paper: 'a4' },
  { type: 'metadata' },
  { type: 'images', format: 'jpeg' },
  { type: 'resize', edge: 1600 },
  { type: 'compress', mb: 5 },
]
export const stepNames: Record<Step['type'], string> = {
  assemble: 'Combine into one PDF',
  rotate: 'Rotate 90° clockwise',
  reverse: 'Reverse page order',
  paper: 'Fit to paper',
  metadata: 'Remove metadata',
  resize: 'Limit longest edge',
  images: 'Export images',
  compress: 'Compress to a target',
}
export const templates: WorkflowDefinition[] = [
  {
    version: 1,
    name: 'Prepare application attachments',
    steps: [stepChoices[0], stepChoices[4], stepChoices[7]],
  },
  { version: 1, name: 'Photos to A4 document', steps: [stepChoices[0], stepChoices[3]] },
  {
    version: 1,
    name: 'Photos for email',
    steps: [stepChoices[5], stepChoices[6], stepChoices[4], { type: 'compress', mb: 1 }],
  },
  { version: 1, name: 'Share a PDF privately', steps: [stepChoices[4]] },
  {
    version: 1,
    name: 'Organize scanned documents',
    steps: [stepChoices[2], stepChoices[0], stepChoices[3], stepChoices[7]],
  },
]
export function applyWorkflow(pages: Page[], input: WorkflowDefinition) {
  const settings = { ...defaults }
  for (const step of workflowSchema.parse(input).steps) {
    switch (step.type) {
      case 'reverse':
        pages = [...pages].reverse()
        break
      case 'rotate':
        pages = editPages(
          pages,
          pages.map((p) => p.id),
          'rotate',
        )
        break
      case 'paper':
        pages = editPages(
          pages,
          pages.map((p) => p.id),
          { paper: step.paper },
        )
        break
      case 'assemble':
        settings.format = 'pdf'
        break
      case 'metadata':
        settings.remove = true
        break
      case 'images':
        settings.format = step.format
        break
      case 'resize':
        settings.maxEdge = step.edge
        break
      case 'compress':
        settings.compress = true
        settings.target = step.mb
        break
    }
  }
  return { pages, settings }
}
export const presets: Record<string, Partial<Settings>> = {
  split: { split: 'every' },
  compress: { compress: true },
  'pdf-image': { format: 'jpeg' },
  'convert-image': { format: 'png' },
  'resize-image': { format: 'jpeg', maxEdge: 1600 },
  'compress-image': { format: 'jpeg', compress: true, target: 1 },
  metadata: { remove: true },
  'clean-image': { format: 'png', remove: true },
}
export function warnings(session: DocumentSession, s: Settings) {
  const active = session.sources.filter((f) => session.pages.some((p) => p.source === f.id))
  const notes = active.flatMap((f) => f.risks)
  if (s.format !== 'pdf' && active.some((f) => f.kind === 'pdf'))
    notes.push('Image export removes selectable text, links and interactive elements.')
  if (s.format === 'jpeg') notes.push('JPEG replaces transparent areas with white.')
  if (session.pages.some((p) => p.crop > 0) && s.format === 'pdf')
    notes.push('Cropping hides PDF content. It does not permanently redact it.')
  if (s.compress) notes.push('Compression may reduce image detail. Check the preview before saving.')
  if (s.remove)
    notes.push(
      'Clears PDF properties except the modification date and removes catalog XMP, or re-encodes images. Embedded information may remain. This is not redaction.',
    )
  return [...new Set(notes)]
}
