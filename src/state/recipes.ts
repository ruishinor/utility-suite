import Dexie from 'dexie'
import { workflowSchema, type WorkflowDefinition } from '../model'
const db = new Dexie('filekit-workflows')
db.version(1).stores({ recipes: 'name' })
const recipes = db.table<WorkflowDefinition, string>('recipes')
export const listRecipes = async () =>
  (await recipes.toArray()).map((item) => workflowSchema.parse(item))
export const saveRecipe = (item: WorkflowDefinition) => recipes.put(workflowSchema.parse(item))
export const deleteRecipe = (name: string) => recipes.delete(name)
const urls = new Set<string>()
export function revokeDownloads() {
  for (const url of urls) URL.revokeObjectURL(url)
  urls.clear()
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  urls.add(url)
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => {
    URL.revokeObjectURL(url)
    urls.delete(url)
  }, 30000)
}
