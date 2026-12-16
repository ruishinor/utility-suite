import { create } from 'zustand'
import {
  defaults,
  presets,
  applyWorkflow,
  type WorkflowDefinition,
  type DocumentSession,
  type Page,
  type Settings,
  type Output,
} from '../model'
type Frame = {
  tool: string
  recipe?: WorkflowDefinition
  pages: Page[]
  settings: Settings
  label: string
}
type Store = DocumentSession &
  Frame & {
    past: Frame[]
    future: Frame[]
    ids: string[]
    result?: Output
    name: string
    choose: (tool: string, recipe?: WorkflowDefinition) => void
    add: (doc: DocumentSession) => void
    change: (label: string, pages: Page[], settings?: Settings) => void
    configure: (patch: Partial<Settings>) => void
    select: (ids: string[]) => void
    history: (back: boolean) => void
    clear: () => void
  }
const initial = {
  pages: [],
  sources: [],
  ids: [],
  tool: 'workspace',
  settings: defaults,
  past: [],
  future: [],
  label: 'Original',
  result: undefined,
  recipe: undefined,
  name: '',
}
const frame = ({ pages, settings, label, tool, recipe }: Frame) => ({
  pages,
  settings,
  label,
  tool,
  recipe,
})
function options(tool: string, pages: Page[], recipe?: WorkflowDefinition) {
  if (recipe) return applyWorkflow(pages, recipe)
  return { pages, settings: { ...defaults, ...presets[tool] } }
}
export const useSession = create<Store>((set, get) => ({
  ...initial,
  select: (ids) => set({ ids }),
  choose: (tool, recipe) => {
    const s = get(),
      next = options(tool, s.pages, recipe)
    if (s.pages.length) {
      if (!recipe) {
        // Keep compatible export options while chaining quick tools.
        const previous = s.settings
        if (
          !['split', 'extract', 'merge', 'image-pdf', 'pdf-image', 'workspace'].includes(tool) &&
          next.settings.format === 'pdf' &&
          previous.format === 'pdf'
        ) {
          next.settings = { ...previous, ...presets[tool] }
        }
        if (previous.remove) next.settings.remove = true
      }
      s.change(recipe?.name ?? 'Choose tool', next.pages, next.settings)
    }
    set({ tool, recipe, result: undefined, ...next })
  },
  add: (doc) => {
    const s = get(),
      first = !s.pages.length
    const added = options(s.tool, doc.pages, s.recipe)
    const next = first ? added : { pages: [...s.pages, ...added.pages], settings: s.settings }
    if (!first) s.change('Add files', next.pages)
    if (first && s.recipe)
      set({
        past: [{ tool: 'workspace', label: 'Original', pages: doc.pages, settings: defaults }],
        label: s.recipe.name,
      })
    set({
      ...next,
      sources: [...s.sources, ...doc.sources],
      ids: [first ? next.pages[0].id : added.pages[0].id],
      result: undefined,
    })
  },
  change: (label, pages, settings = get().settings) =>
    set((s) => ({
      pages,
      settings,
      label,
      past: [...s.past, frame(s)].slice(-80),
      future: [],
      ids: selected(s.ids, pages),
      result: undefined,
    })),
  configure: (patch) => set((s) => ({ settings: { ...s.settings, ...patch }, result: undefined })),
  history: (back) =>
    set((s) => {
      const next = back ? s.past.at(-1) : s.future[0]
      if (!next) return {}
      return {
        ...next,
        ids: selected(s.ids, next.pages),
        result: undefined,
        past: back ? s.past.slice(0, -1) : [...s.past, frame(s)],
        future: back ? [frame(s), ...s.future] : s.future.slice(1),
      }
    }),
  clear: () => set(initial),
}))
function selected(ids: string[], pages: Page[]) {
  const valid = ids.filter((id) => pages.some((p) => p.id === id))
  return valid.length || !pages.length ? valid : [pages[0].id]
}
