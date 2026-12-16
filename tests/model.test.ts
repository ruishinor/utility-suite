import { describe, it, expect } from 'vitest'
import {
  defaults,
  assertRasterBudget,
  dimensions,
  editPages,
  move,
  pageGroups,
  outputGroups,
  describeExport,
  splitForRetry,
  originalPage,
  templates,
  workflowSchema,
  applyWorkflow,
  type Page,
} from '../src/model'
import { matchTools } from '../src/tools'
import { identify } from '../src/engine/read'
const p: Page = {
  id: 'one',
  source: 'a',
  index: 1,
  width: 300,
  height: 500,
  paper: 'original',
  rotation: 0,
  crop: 0,
}
const pages = [p, { ...p, index: 2, id: 'two' }, { ...p, index: 3, id: 'three' }]
describe('Raster allocation limit', () => {
  it('accepts the exact limit and rejects oversized or invalid dimensions', () => {
    expect(() => assertRasterBudget(8000, 6000)).not.toThrow()
    for (const [w, h] of [[8001, 6000], [0, 100], [-1, 100], [Infinity, 100], [NaN, 100]]) {
      expect(() => assertRasterBudget(w, h)).toThrow(/too much memory/)
    }
  })
})
describe('Non-destructive editing', () => {
  it('rotates a copy independently', () => {
    const [first, copy] = editPages([p], ['one'], 'duplicate')
    expect(first.id).not.toBe(copy.id)
    const edited = editPages([first, copy], [copy.id], 'rotate')
    expect(dimensions(edited[1])).toEqual({ width: 500, height: 300 })
    expect(edited[0]).toBe(p)
    expect(move(edited, 1, 0)[0].index).toBe(1)
    expect(edited[0].rotation).toBe(0)
  })
  it('selects, reorders and splits ranges', () => {
    const groups = pageGroups(pages, { ...defaults, split: 'groups', ranges: '2,1; 2-3' })
    expect(groups.map((g) => g.map((p) => p.index))).toEqual([
      [2, 1],
      [2, 3],
    ])
    for (const ranges of ['1-0', '0', 'a', '3-2', '1-6', '1,,2'])
      expect(() => pageGroups(pages, { ...defaults, ranges })).toThrow()
  })
  it('describes output grouping and preserves range and target during split recovery', () => {
    const settings = { ...defaults, ranges: '3,1,3', target: 0.001, compress: true, remove: true }
    const retry = splitForRetry(pages, settings)
    expect(retry).toMatchObject({ split: 'groups', ranges: '3;1;3', target: 0.001, compress: true, remove: true })
    expect(outputGroups(pages, retry).map(g => g.map(p => p.index))).toEqual([[3], [1], [3]])
    expect(splitForRetry(pages, defaults)).toMatchObject({ split: 'every', ranges: '' })
    expect(describeExport(pages, { ...settings, format: 'png' })).toMatchObject({ count: 3, pageCount: 3, error: '' })
    expect(describeExport(pages, { ...settings, ranges: '4' }).error).not.toBe('')
  })
  it('compares against original geometry without undoing source edits', () => {
    const edited = { ...p, rotation: 90, crop: 10, paper: 'a4' as const }
    expect(originalPage(edited)).toEqual(p)
    expect(edited).toMatchObject({ rotation: 90, crop: 10, paper: 'a4' })
  })
  it('recognizes files independently of extensions', () => {
    expect(identify(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf')
    expect(() => identify(new TextEncoder().encode('PDF'))).toThrow()
  })
})
describe('Reusable settings', () => {
  it('runs every shipped workflow', () => {
    for (const item of templates) expect(applyWorkflow(pages, item).pages.length).toBe(3)
    expect(applyWorkflow(pages, templates[2]).settings).toMatchObject({
      format: 'jpeg',
      compress: true,
      maxEdge: 1600,
    })
  })
  it('rejects extra data, unknown steps and conflicting outputs', () => {
    const sample = templates[0]
    for (const invalid of [
      { ...sample, file: 'secret.pdf' },
      { ...sample, version: 2 },
      { ...sample, steps: [{ type: 'send' }] },
      { ...sample, steps: [{ type: 'compress', mb: 5 }, { type: 'metadata' }] },
      { ...sample, steps: [{ type: 'assemble' }, { type: 'images', format: 'png' }] },
    ])
      expect(workflowSchema.safeParse(invalid).success).toBe(false)
  })
  it('finds familiar tasks', () => {
    expect(matchTools('Make this small enough to email').some((t) => t.id === 'compress')).toBe(true)
    expect(matchTools('combine photos').some((t) => t.id === 'image-pdf')).toBe(true)
  })
})
