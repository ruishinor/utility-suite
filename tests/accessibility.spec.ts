import { test, expect, type Page, type Locator } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const input = (page: Page) => page.locator('input[type=file]').first()
async function fixture() {
  const pdf = await PDFDocument.create()
  pdf.addPage([300, 400]).drawText('First synthetic page', { x: 30, y: 300 })
  pdf.addPage([450, 600]).drawText('Second synthetic page', { x: 30, y: 400 })
  return { name: 'synthetic-pages.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
}
async function audit(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  expect(result.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([])
}
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 65; i++) {
    if (await target.evaluate(el => el === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  await expect(target).toBeFocused()
}
async function reflow(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
}

test('keyboard navigation, editing, review and download have usable focus', async ({ page }) => {
  // Arm interception before navigation, rather than racing subscription setup
  // against the native file dialog triggered by the very next key press.
  const keepInterception = () => {}
  page.on('filechooser', keepInterception)
  await page.addInitScript(() => {
    const events: { type: string; target: string; trusted: boolean; active: boolean | null }[] = []
    const record = (event: Event) => {
      const el = event.target instanceof HTMLElement ? event.target : null
      if (!el) return
      if (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Enter') return
      if (event.type === 'click' && !el.closest('button,input[type=file]')) return
      events.push({
        type: event.type,
        target: el.matches('input[type=file]') ? 'file input' : el.closest('button')?.textContent?.trim() || el.tagName,
        trusted: event.isTrusted,
        active: navigator.userActivation?.isActive ?? null,
      })
    }
    window.addEventListener('keydown', record, true)
    window.addEventListener('click', record, true)
    Object.assign(window, { filekitPickerEvents: events })
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Skip to content' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await page.keyboard.press('/')
  await expect(page.getByRole('textbox', { name: 'Find a tool' })).toBeFocused()
  await page.keyboard.type('merge pdf')
  const merge = page.getByRole('button', { name: /^Merge PDF/ })
  await tabTo(page, merge)
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  const pick = button(page, 'Select files')
  await tabTo(page, pick)
  await expect(pick).toBeFocused()
  try {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 12000 }),
      pick.press('Enter'),
    ])
    expect(await chooser.element().getAttribute('type')).toBe('file')
    await chooser.setFiles(await fixture())
  } catch (error) {
    // Synthetic test-only event diagnostics distinguish lost keyboard activation
    // from a missed filechooser event. Do not log filenames or document bytes.
    console.error('Keyboard picker event sequence:', await page.evaluate(() =>
      (window as unknown as { filekitPickerEvents: unknown[] }).filekitPickerEvents))
    throw error
  } finally {
    page.off('filechooser', keepInterception)
  }
  await expect(page.locator('.page-item')).toHaveCount(2)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await tabTo(page, button(page, 'Page 2 from synthetic-pages.pdf'))
  await page.keyboard.press('Enter')
  await page.keyboard.press('r')
  await expect(button(page, 'Undo')).toBeEnabled()
  await tabTo(page, button(page, 'Review export'))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Ready to download' })).toBeVisible()
  await tabTo(page, button(page, 'Download'))
  const download = page.waitForEvent('download')
  await page.keyboard.press('Enter')
  const output = await PDFDocument.load(readFileSync(await (await download).path()))
  expect(output.getPages().map(p => p.getRotation().angle)).toEqual([0, 90])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('main')))).toBe(true)
})

test('shortcuts respect focus, errors have descriptions and theme has a checked state', async ({ page }) => {
  await page.goto('/')
  const tools = page.getByRole('link', { name: 'Tools', exact: true })
  await tools.focus()
  await page.keyboard.press('/')
  await expect(tools).toBeFocused()
  const privacy = button(page, 'Privacy & local processing')
  await privacy.focus()
  await page.keyboard.press('Enter')
  const privacyDialog = page.getByRole('dialog')
  await expect(privacyDialog).toBeVisible()
  await expect.poll(() => privacyDialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
  await button(page, 'Close dialog').focus()
  await page.evaluate(() => {
    const keys: { key: string; prevented: boolean }[] = []
    window.addEventListener('keydown', event => keys.push({ key: event.key, prevented: event.defaultPrevented }))
    Object.assign(window, { filekitDialogKeys: keys })
  })
  await page.keyboard.press('/')
  expect(await page.evaluate(() => (window as unknown as { filekitDialogKeys: { key: string; prevented: boolean }[] }).filekitDialogKeys)).toContainEqual({ key: '/', prevented: true })
  await expect.poll(() => privacyDialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
  await expect(page.getByRole('textbox', { name: 'Find a tool', includeHidden: true })).not.toBeFocused()
  await page.keyboard.press('Escape')
  await expect(privacy).toBeFocused()
  await button(page, 'Appearance').click()
  await expect(page.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
  const light = await page.getByRole('menuitemradio', { name: 'Light' }).boundingBox()
  const dark = await page.getByRole('menuitemradio', { name: 'Dark' }).boundingBox()
  expect(dark!.y).toBeGreaterThanOrEqual(light!.y + light!.height - 1)
  await page.getByRole('menuitemradio', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('nav a[aria-current="page"]')).toHaveCSS('color', 'rgb(169, 208, 245)')
  await expect(page.locator('nav a[aria-current="page"]')).toHaveCSS('background-color', 'rgb(39, 60, 82)')
  await audit(page)
  await input(page).setInputFiles(await fixture())
  await expect(page.locator('.page-item')).toHaveCount(2)
  await audit(page)
  await tools.focus()
  await page.keyboard.press('r')
  await expect(button(page, 'Undo')).toBeDisabled()
  const filename = page.getByRole('textbox', { name: 'File name' })
  await filename.fill('example')
  await filename.press('r')
  await expect(filename).toHaveValue('exampler')
  await expect(button(page, 'Undo')).toBeDisabled()
  await expect(page.getByRole('textbox', { name: 'Pages to export', exact: true })).toBeVisible()
  await input(page).setInputFiles({ name: 'invalid.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.2 invalid') })
  const error = page.getByRole('dialog', { name: 'Could not open files' })
  await expect(error).toHaveAccessibleDescription(/could not be inspected/i)
  await audit(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('.page-item')).toHaveCount(2)
})

test('narrow and landscape layouts retain controls and dialog access', async ({ page }) => {
  await page.goto('/')
  for (const [w,h] of [[320,700],[390,844],[667,375],[768,1024]]) await reflow(page,w,h)
  await page.setViewportSize({ width: 320, height: 700 })
  await input(page).setInputFiles(await fixture())
  await expect(page.locator('.page-item')).toHaveCount(2)
  await expect(page.getByRole('status').filter({ hasText: '1 selected' })).toBeVisible()
  for (const [w,h] of [[320,700],[390,844],[667,375],[768,1024]]) await reflow(page,w,h)
  await page.setViewportSize({ width: 320, height: 700 })
  await audit(page)
  await button(page, 'Review export').click()
  await expect(page.getByRole('dialog', { name: 'Ready to download' })).toBeVisible()
  await reflow(page,320,700)
  await expect(button(page, 'Download')).toBeVisible()
  await audit(page)
  await page.keyboard.press('Escape')
  await page.getByRole('link', { name: 'Workflows' }).click()
  await button(page, 'New workflow').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await reflow(page,320,700)
  await audit(page)
})

test.describe('touch input emulation', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('select and move pages without dragging; use touch where supported', async ({ page, browserName }) => {
    await page.goto('/')
    const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
    // The hosted Linux Firefox/WebKit engines may not expose touch hardware.
    // Require real emulated touch events in Chromium; retain the same control
    // geometry, selection, reorder and output checks in every engine.
    if (browserName === 'chromium') expect(touch).toBe(true)
    test.info().annotations.push({ type: 'input modality', description: touch ? 'emulated touch' : 'narrow-screen pointer' })
    await page.evaluate(() => {
      const events: string[] = []
      window.addEventListener('pointerdown', event => events.push(event.pointerType))
      Object.assign(window, { filekitTestPointerTypes: events })
    })
    const activate = (locator: Locator) => touch ? locator.tap() : locator.click()
    await input(page).setInputFiles(await fixture())
    await expect(page.locator('.page-item')).toHaveCount(2)
    const first = page.getByRole('checkbox', { name: 'Select page 1', exact: true })
    const second = page.getByRole('checkbox', { name: 'Select page 2', exact: true })
    const target = second.locator('..')
    const box = await target.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(44)
    const thumb = await button(page, 'Page 2 from synthetic-pages.pdf').boundingBox()
    expect(box!.y).toBeGreaterThanOrEqual(thumb!.y + thumb!.height - 1)
    await activate(target)
    const pointerTypes = await page.evaluate(() => (window as unknown as { filekitTestPointerTypes: string[] }).filekitTestPointerTypes)
    expect(pointerTypes).toContain(touch ? 'touch' : 'mouse')
    await expect(first).toBeChecked()
    await expect(second).toBeChecked()
    await expect(page.getByRole('status').filter({ hasText: '2 selected' })).toBeVisible()
    await activate(button(page, 'Page 2 from synthetic-pages.pdf'))
    await activate(button(page, 'Move page earlier'))
    await activate(button(page, 'Review export'))
    await expect(page.getByRole('dialog', { name: 'Ready to download' })).toBeVisible()
    const download = page.waitForEvent('download')
    await activate(button(page, 'Download'))
    const output = await PDFDocument.load(readFileSync(await (await download).path()))
    expect(output.getPages().map(p => p.getWidth())).toEqual([450, 300])
  })
})

test('appearance presets and modes are independent, persistent and accessible', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('theme')) localStorage.setItem('theme', 'dark')
    if (!localStorage.getItem('colourPreset')) localStorage.setItem('colourPreset', 'obsolete')
  })
  await page.goto('/')
  const root = page.locator('html')
  const menu = async (name: string) => {
    await button(page, 'Appearance').click()
    await page.getByRole('menuitemradio', { name, exact: true }).click()
  }
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await expect(root).toHaveAttribute('data-preset', 'slate')
  await menu('Light')
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(root).toHaveAttribute('data-preset', 'slate')
  await audit(page)
  await menu('Services Burgundy')
  await expect(root).toHaveAttribute('data-preset', 'burgundy')
  await expect(root).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Select files' })).toHaveCSS('background-color', 'rgb(139, 28, 28)')
  await expect(page.locator('.drop')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.locator('.tool-operation').first()).toHaveCSS('background-color', 'rgb(232, 237, 242)')
  await audit(page)
  await menu('Dark')
  await expect(root).toHaveAttribute('data-preset', 'burgundy')
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: 'Select files' })).toHaveCSS('background-color', 'rgb(182, 38, 38)')
  await expect(page.locator('.drop')).toHaveCSS('background-color', 'rgb(41, 59, 78)')
  await expect(page.locator('.tool-operation').first()).toHaveCSS('background-color', 'rgb(27, 42, 58)')
  await audit(page)
  await page.reload()
  await expect(root).toHaveAttribute('data-preset', 'burgundy')
  await expect(root).toHaveAttribute('data-theme', 'dark')
  await menu('System')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.getByRole('button', { name: 'Select files' })).toHaveCSS('background-color', 'rgb(139, 28, 28)')
  await expect(page.locator('.drop')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.locator('.tool-operation').first()).toHaveCSS('background-color', 'rgb(232, 237, 242)')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.getByRole('button', { name: 'Select files' })).toHaveCSS('background-color', 'rgb(182, 38, 38)')
  await expect(page.locator('.drop')).toHaveCSS('background-color', 'rgb(41, 59, 78)')
  await expect(page.locator('.tool-operation').first()).toHaveCSS('background-color', 'rgb(27, 42, 58)')
  await menu('Slate & Blue')
  await expect(root).toHaveAttribute('data-theme', 'system')
  await expect(page.getByRole('button', { name: 'Select files' })).toHaveCSS('background-color', 'rgb(140, 181, 220)')
  await input(page).setInputFiles(await fixture())
  await expect(page.locator('.page-item')).toHaveCount(2)
  await audit(page)
  await menu('Services Burgundy')
  await audit(page)
  await button(page, 'Review export').click()
  await expect(page.getByRole('dialog', { name: 'Ready to download' })).toBeVisible()
  await audit(page)
})

test('invalid routes and stored appearance recover without clearing open pages', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('theme')) localStorage.setItem('theme', 'invalid')
  })
  await page.goto('/#tool/unknown')
  await expect(page).toHaveURL(/#tools$/)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'system')
  await expect(page.getByRole('link', { name: 'Tools', exact: true })).toHaveAttribute('aria-current', 'page')
  await input(page).setInputFiles(await fixture())
  await expect(page.locator('.page-item')).toHaveCount(2)
  await page.evaluate(() => { location.hash = 'tool/unknown' })
  await expect(page).toHaveURL(/#workspace$/)
  await expect(page.locator('.page-item')).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'Workspace', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('visible appearance selector and format/action cues work at 320px and persist', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  const appearance = button(page, 'Appearance')
  await expect(appearance.getByText('Appearance', { exact: true })).toBeVisible()
  await reflow(page, 320, 700)
  await appearance.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitemradio', { name: 'Services Burgundy' })).toBeVisible()
  await page.getByRole('menuitemradio', { name: 'Services Burgundy' }).click()
  await appearance.click()
  await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-preset', 'burgundy')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const merge = page.getByRole('button', { name: /^Merge PDF/ })
  await expect(merge.locator('.format-symbol')).toHaveText('PDF')
  await expect(merge.locator('.format-page')).toHaveCSS('fill', 'rgb(182, 38, 38)')
  await expect(merge.locator('.format-label')).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await expect(merge.locator('.tool-operation svg')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Resize images/ }).locator('.format-symbol')).toHaveText('IMG')
  await button(page, 'Favorite Merge PDF').click()
  const saved = button(page, 'Unfavorite Merge PDF')
  await expect(saved).toHaveAttribute('aria-pressed', 'true')
  await expect(saved).toHaveCSS('color', 'rgb(255, 218, 101)')
  await expect(saved.locator('svg')).toHaveAttribute('fill', 'currentColor')
  const formatBox = await merge.locator('.tool-symbol').boundingBox()
  const starBox = await saved.boundingBox()
  expect(formatBox!.x + formatBox!.width).toBeLessThanOrEqual(starBox!.x)
  await button(page, 'Favorites').click()
  await expect(button(page, 'Favorites')).toHaveCSS('color', 'rgb(255, 218, 101)')
  await expect(merge).toBeVisible()
  await audit(page)
  const second = await context.newPage()
  await second.goto('/')
  await expect(second.locator('html')).toHaveAttribute('data-preset', 'burgundy')
  await expect(second.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(button(second, 'Unfavorite Merge PDF')).toBeVisible()
  await second.close()
  await appearance.click()
  await page.getByRole('menuitemradio', { name: 'Light', exact: true }).click()
  await expect(button(page, 'Favorites')).toHaveCSS('color', 'rgb(128, 91, 0)')
  await audit(page)
})

test('FAQ and product attribution are accessible without leaving the workspace', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  const footer = page.locator('footer')
  await expect(footer.getByRole('link', { name: 'Holf Services', exact: true })).toHaveAttribute('href', 'https://holf.services/')
  await expect(footer.getByRole('link', { name: 'More tools', exact: true })).toHaveAttribute('href', 'https://holf.services/en/simpleutility/')
  await expect(footer.getByRole('link', { name: 'Get in touch', exact: true })).toHaveAttribute('href', 'https://holf.services/en/contact/')
  await input(page).setInputFiles(await fixture())
  await expect(page.locator('.page-item')).toHaveCount(2)
  const faq = button(page, 'FAQ')
  await faq.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Frequently asked questions' })
  await expect(dialog).toBeVisible()
  const question = dialog.getByText('Are my files uploaded?', { exact: true })
  await question.focus()
  await page.keyboard.press('Enter')
  await expect(dialog.getByText(/FileKit processes your documents on this device/)).toBeVisible()
  await dialog.getByText('How do I report a problem or suggest a feature?', { exact: true }).click()
  await expect(dialog.getByRole('link', { name: 'info@holf.services' })).toHaveAttribute('href', 'mailto:info@holf.services?subject=FileKit%20feedback')
  await reflow(page, 320, 700)
  await audit(page)
  await page.keyboard.press('Escape')
  await expect(faq).toBeFocused()
  await expect(page.locator('.page-item')).toHaveCount(2)
})
