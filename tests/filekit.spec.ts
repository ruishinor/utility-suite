import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import AxeBuilder from '@axe-core/playwright'

async function fixture(form = false) {
  const doc = await PDFDocument.create()
  doc.setAuthor('Private Author')
  for (const title of ['Cover', 'Résumé'])
    doc.addPage([400, 600]).drawText(title, { x: 40, y: 500, size: 26 })
  if (form) doc.getForm().createTextField('test').addToPage(doc.getPage(0))
  return { name: 'confidential.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}
async function photo(page: Page) {
  const jpeg = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 960
    c.height = 720
    const ctx = c.getContext('2d')!
    const d = ctx.createImageData(960, 720)
    for (let i = 0; i < d.data.length; i += 4) {
      const a = i / 4,
        x = a % 960,
        y = Math.floor(a / 960)
      d.data.set([(x * y) % 251, (x ^ y) % 256, (x + 3 * y) % 256, 255], i)
    }
    ctx.putImageData(d, 0, 0)
    return c.toDataURL('image/jpeg', 0.98).split(',')[1]
  })
  return { name: 'family.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') }
}
function withPdf<T>(bytes: Uint8Array, run: (path: string, folder: string) => T): T {
  const folder = mkdtempSync(join(tmpdir(), 'filekit-synthetic-'))
  try {
    const path = join(folder, 'sample.pdf')
    writeFileSync(path, bytes)
    return run(path, folder)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
function checkPdf(bytes: Uint8Array) {
  withPdf(bytes, (path) => execFileSync('qpdf', ['--check', path], { stdio: 'pipe' }))
}
function pageText(bytes: Uint8Array) {
  return withPdf(bytes, (path) =>
    execFileSync('pdftotext', [path, '-'], { encoding: 'utf8' })
      .split('\f')
      .slice(0, -1)
      .map((text) => text.trim()),
  )
}
async function download(page: Page) {
  const wait = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const path = await (await wait).path()
  const bytes = readFileSync(path)
  if (bytes.subarray(0, 5).toString() === '%PDF-') checkPdf(bytes)
  else if (bytes.subarray(0, 2).toString() === 'PK')
    for (const entry of Object.values(unzipSync(bytes)))
      if (Buffer.from(entry.subarray(0, 5)).toString() === '%PDF-') checkPdf(entry)
  return bytes
}
const input = (page: Page) => page.locator('input[type=file]').first()
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const ready = (page: Page) => expect(page.getByText('Ready to download')).toBeVisible()
async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
}
test.beforeEach(async ({ page }) => {
  await page.goto('/')
})
test('mixed submission, undo, compression and text preservation', async ({ page }) => {
  const external: string[] = []
  page.on('request', (req) => {
    if (
      (!req.url().startsWith('http://127.0.0.1:4173/') &&
        !req.url().startsWith('blob:') &&
        !req.url().startsWith('data:')) ||
      req.method() !== 'GET'
    )
      external.push(req.method())
  })
  await input(page).setInputFiles([await fixture(), await photo(page)])
  await button(page, 'Page 3 from family.jpg').click()
  await button(page, 'Move page earlier').click()
  await button(page, 'Rotate').click()
  await button(page, 'Undo').click()
  await button(page, 'Redo').click()
  await page.getByLabel('Compress to a target').check()
  await page.getByLabel('Maximum MB per file').fill('0.4')
  await button(page, 'Review export').click()
  await ready(page)
  const bytes = await download(page)
  expect(bytes.byteLength).toBeLessThanOrEqual(400000)
  const pdf = await PDFDocument.load(bytes)
  expect(pdf.getPageCount()).toBe(3)
  expect(pdf.getPage(1).getRotation().angle).toBe(90)
  expect(pdf.getPage(2).getWidth()).toBe(400)
  expect(pageText(bytes)).toEqual(['Cover', '', 'Résumé'])
  expect(external).toEqual([])
})
test('unreachable limit stays honest and split files open', async ({ page }) => {
  await page.getByRole('button', { name: /^Compress PDF/ }).click()
  await input(page).setInputFiles(await fixture())
  await page.getByLabel('Maximum MB per file').fill('0.0001')
  await button(page, 'Review export').click()
  await expect(page.getByText('Target size not reached')).toBeVisible()
  await page.getByRole('dialog').getByText('Split PDF').click()
  await button(page, 'Review export').click()
  await ready(page)
  const entries = Object.values(unzipSync(await download(page)))
  expect(entries).toHaveLength(2)
  for (const file of entries) expect((await PDFDocument.load(file)).getPageCount()).toBe(1)
  expect(entries.map((file) => pageText(file))).toEqual([['Cover'], ['Résumé']])
})
test('rotate a duplicate only, crop, scale and clear metadata', async ({ page }) => {
  await input(page).setInputFiles(await fixture())
  await button(page, 'Duplicate').click()
  await button(page, 'Page 2 from confidential.pdf').click()
  await button(page, 'Rotate').click()
  await button(page, 'Crop').click()
  await page.getByLabel('Crop margins').selectOption('5')
  await page.getByLabel('Page size').selectOption('a4')
  await page.getByLabel('Remove metadata').check()
  await button(page, 'Review export').click()
  await ready(page)
  const pdf = await PDFDocument.load(await download(page))
  expect(pdf.getPageCount()).toBe(3)
  expect(pdf.getAuthor()).toBeUndefined()
  expect(pdf.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0])
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 1)
})
test('form and malformed input fail safely', async ({ page }) => {
  await input(page).setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.2 invalid'),
  })
  await expect(page.getByText('Could not open files')).toBeVisible()
  await page.keyboard.press('Escape')
  await input(page).setInputFiles(await fixture(true))
  await expect(button(page, 'Review export')).toBeDisabled()
  await expect(page.getByText(/interactive form/i)).toBeVisible()
})
test('workflow persists but documents do not', async ({ page }) => {
  await page.getByRole('link', { name: 'Workflows' }).click()
  await button(page, 'New workflow').click()
  await page.getByLabel('Workflow name').fill('My submission')
  await page.getByLabel('Add step').selectOption('3')
  await button(page, 'Save workflow').click()
  await expect(page.getByText('My submission')).toBeVisible()
  await page.reload()
  const row = page.locator('article').filter({ hasText: 'My submission' })
  await row.getByText('Use workflow').click()
  await input(page).setInputFiles(await fixture())
  await expect(page.getByLabel('Page size')).toHaveValue('a4')
  await button(page, 'Clear session').click()
  await page.getByRole('dialog').getByText('Clear session', { exact: true }).click()
  await page.getByRole('link', { name: 'Workspace' }).click()
  await expect(page.getByText('Drop files here')).toBeVisible()
})
test('offline reload and local PDF to PNG', async ({ page, context }) => {
  await expect(button(page, 'Ready offline')).toBeVisible({ timeout: 25000 })
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: /^PDF to images/ }).click()
  await input(page).setInputFiles(await fixture())
  await page.getByLabel('Output format').selectOption('png')
  await page.getByLabel('Pages to export').fill('2')
  await button(page, 'Review export').click()
  await ready(page)
  const bytes = await download(page)
  expect(bytes.subarray(1, 4).toString()).toBe('PNG')
  expect(bytes.readUInt32BE(16)).toBe(800)
})
test('phone layout, keyboard search and accessible workspace', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await audit(page)
  await page.keyboard.press('/')
  await page.keyboard.type('resize images')
  await page.getByRole('button', { name: /^Resize images/ }).click()
  await input(page).setInputFiles(await photo(page))
  await page.getByLabel('Longest edge').fill('360')
  await expect(page.locator('.viewer canvas')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await audit(page)
  await button(page, 'Review export').click()
  await ready(page)
  const data = await download(page)
  expect(data[0]).toBe(255)
  expect(data[1]).toBe(216)
})

test('favorite tools and JSON workflow round trip without documents', async ({ page }) => {
  await button(page, 'Favorite Merge PDF').click()
  await page.reload()
  await button(page, 'Favorites').click()
  await expect(page.locator('article')).toHaveCount(1)
  await page.getByRole('link', { name: 'Workflows' }).click()
  const waiting = page.waitForEvent('download')
  await button(page, 'Export Photos for email').click()
  const file = await (await waiting).path()
  const data = JSON.parse(readFileSync(file, 'utf8'))
  expect(Object.keys(data).sort()).toEqual(['name', 'steps', 'version'])
  const upload = page.locator('main input[type=file]')
  await upload.setInputFiles({
    name: 'workflow.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...data, files: ['should not import'] })),
  })
  await expect(page.getByText(/Invalid or incompatible/)).toBeVisible()
  await page.keyboard.press('Escape')
  await upload.setInputFiles({
    name: 'workflow.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await button(page, 'Save workflow').click()
  await expect(page.getByText('Saved on this device')).toBeVisible()
})
test('cancel during intake and resume with original pages', async ({ page }) => {
  const first = await fixture()
  await input(page).setInputFiles(first)
  await expect(page.locator('.viewer canvas')).toBeVisible()
  const doc = await PDFDocument.create()
  for (let i = 0; i < 120; i++) doc.addPage().drawText('Page ' + i)
  await input(page).setInputFiles({
    name: 'long.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  })
  await button(page, 'Cancel').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.page-item')).toHaveCount(2)
  await button(page, 'Review export').click()
  await ready(page)
  expect((await PDFDocument.load(await download(page))).getPageCount()).toBe(2)
})
test('workflow on images, custom ranges and keyboard editing', async ({ page }) => {
  await page.getByRole('link', { name: 'Workflows' }).click()
  await page
    .locator('article')
    .filter({ hasText: 'Photos to A4 document' })
    .getByText('Use workflow')
    .click()
  const image = await photo(page)
  await input(page).setInputFiles([image, { ...image, name: 'second.jpg' }])
  await expect(page.getByLabel('Page size')).toHaveValue('a4')
  await button(page, 'Page 1 from family.jpg').click()
  await page.keyboard.press('r')
  await page.keyboard.press('Control+z')
  await page.getByLabel('Split output').selectOption('groups')
  await page.getByLabel('Groups separated by semicolons').fill('2;1,2')
  await button(page, 'Review export').click()
  await ready(page)
  await page.getByLabel('Review a file').selectOption('1')
  await expect(page.getByRole('dialog').getByText('1 of 2')).toBeVisible()
  const entries = Object.values(unzipSync(await download(page)))
  expect((await PDFDocument.load(entries[1])).getPageCount()).toBe(2)
})

test('offline reordered and duplicated PDF retains distinct page geometries', async ({ page, context }) => {
  await expect(button(page, 'Ready offline')).toBeVisible({ timeout: 25000 })
  await context.setOffline(true)
  await page.reload()
  const doc = await PDFDocument.create()
  doc.addPage([320, 480]).drawText('First page')
  doc.addPage([500, 700]).drawText('Second page')
  await input(page).setInputFiles({
    name: 'synthetic-order.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  })
  await page.getByLabel('Pages to export').fill('2,1,2')
  await button(page, 'Review export').click()
  await ready(page)
  const bytes = await download(page)
  const output = await PDFDocument.load(bytes)
  expect(pageText(bytes)).toEqual(['Second page', 'First page', 'Second page'])
  expect(output.getPages().map((p) => [p.getWidth(), p.getHeight()])).toEqual([
    [500, 700], [320, 480], [500, 700],
  ])
})

test('password-protected input is rejected without losing an open document', async ({ page }) => {
  const source = await fixture()
  const encrypted = withPdf(source.buffer, (path, folder) => {
    const target = join(folder, 'encrypted.pdf')
    execFileSync('qpdf', ['--encrypt', 'synthetic-password', 'synthetic-owner', '256', '--', path, target])
    return readFileSync(target)
  })
  await input(page).setInputFiles(source)
  await expect(page.locator('.page-item')).toHaveCount(2)
  await input(page).setInputFiles({ ...source, name: 'encrypted.pdf', buffer: encrypted })
  await expect(page.getByText(/Password-protected PDFs cannot be opened/)).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.page-item')).toHaveCount(2)
  await button(page, 'Review export').click()
  await ready(page)
  expect(pageText(await download(page))).toEqual(['Cover', 'Résumé'])
})

test('still PNG metadata is accepted and animated images are rejected', async ({ page }) => {
  const still = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADHRFWHRDb21tZW50AGFjVEzG7PoNAAAAEklEQVR4nGP8z4AdMOEQH6QSAM1BAQ/oQeJvAAAAAElFTkSuQmCC', 'base64')
  const apng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACGFjVEwAAAACAAAAAPONk3AAAAAaZmNUTAAAAAAAAAAIAAAACAAAAAAAAAAAAAEACgAA8k66YgAAABJJREFUeJxj/M+AHTDhEB+kEgDNQQEP6EHibwAAABpmY1RMAAAAAQAAAAgAAAAIAAAAAAAAAAAAAQAKAABpPVC2AAAAGGZkQVQAAAACeJxjZGD4z4ANMGEVHbQSAMtDAQ+LnnysAAAAAElFTkSuQmCC', 'base64')
  // Valid tEXt chunk before acTL pushes animation control beyond the initial file header.
  const padding = Buffer.concat([Buffer.from('0000045474455874436f6d6d656e7400', 'hex'), Buffer.alloc(1100, 0x61), Buffer.from('b7f02515', 'hex')])
  const lateAnimation = Buffer.concat([apng.subarray(0, 33), padding, apng.subarray(33)])
  const webp = Buffer.from('UklGRsQAAABXRUJQVlA4WAoAAAACAAAABwAABwAAQU5JTQYAAAAAAAAAAABBTk1GSgAAAAAAAAAAAAcAAAcAAGQAAAJWUDggMgAAADABAJ0BKggACAABQCYloAADcAD+8ut///mwP/bz/wR6Af//0uD//pcH//S4P/SkAAAAQU5NRkYAAAAAAAAAAAAHAAAHAABkAAAAVlA4IC4AAAA0AQCdASoIAAgAAAAmJaAAA3AA/vtV4///S4P/+lwf/9Lg/9Lg//rV5Vesq6AA', 'base64')
  await input(page).setInputFiles([
    { name: 'still.png', mimeType: 'image/png', buffer: still },
    { name: 'animated.png', mimeType: 'image/png', buffer: lateAnimation },
    { name: 'animated.webp', mimeType: 'image/webp', buffer: webp },
  ])
  await expect(page.getByText(/Animated PNG cannot be converted/)).toBeVisible()
  await expect(page.getByText(/Animated WebP cannot be converted/)).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.locator('.page-item')).toHaveCount(1)
  await button(page, 'Review export').click()
  await ready(page)
  expect((await PDFDocument.load(await download(page))).getPageCount()).toBe(1)
})
