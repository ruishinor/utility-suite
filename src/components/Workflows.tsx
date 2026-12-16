import { useEffect, useRef, useState } from 'react'
import {
  Plus,
  Upload,
  ArrowDown,
  ArrowUp,
  Trash2,
  Play,
  Pencil,
  Download,
  Workflow,
  ArrowRight,
} from 'lucide-react'
import {
  workflowSchema,
  templates,
  stepNames,
  stepChoices,
  stem,
  type WorkflowDefinition,
  type Step,
} from '../model'
import { deleteRecipe, download, listRecipes, saveRecipe } from '../state/recipes'
import { Modal } from './Modal'
type Props = { run: (w: WorkflowDefinition) => void; report: (text: string) => void }
export function Workflows({ run, report }: Props) {
  const [saved, setSaved] = useState<WorkflowDefinition[]>([])
  const [edit, setEdit] = useState<WorkflowDefinition>()
  const [error, fail] = useState('')
  const [erase, remove] = useState<string>()
  const [existing, rename] = useState('')
  const file = useRef<HTMLInputElement>(null)
  function reload() {
    listRecipes()
      .then(setSaved)
      .catch(() => fail('Browser storage is unavailable. You can still run and export workflows.'))
  }
  useEffect(reload, [])
  function open(w: WorkflowDefinition, stored = false) {
    rename(stored ? w.name : '')
    fail('')
    setEdit(w)
  }
  async function save() {
    const result = workflowSchema.safeParse(edit)
    if (!result.success) {
      fail(result.error.issues[0].message)
      return
    }
    if (existing !== result.data.name && saved.some((w) => w.name === result.data.name)) {
      fail('Choose a unique name to keep both workflows.')
      return
    }
    try {
      await saveRecipe(result.data)
      if (existing && existing !== result.data.name) await deleteRecipe(existing)
      setEdit(undefined)
      fail('')
      reload()
    } catch {
      fail('Could not save. Check your browser storage settings.')
    }
  }
  function update(index: number, step?: Step) {
    if (edit)
      setEdit({
        ...edit,
        steps: step
          ? edit.steps.map((s, i) => (i === index ? step : s))
          : edit.steps.filter((_, i) => i !== index),
      })
  }
  function section(title: string, items: WorkflowDefinition[], local: boolean) {
    return (
      <section>
        <h2>{title}</h2>
        <div className="workflow-grid">
          {items.map((w, i) => (
            <article key={w.name} className="panel flow">
              <div className="line">
                <span className={'tile ' + ['coral', 'green', 'blue', 'violet', 'amber'][i % 5]}>
                  <Workflow />
                </span>
                <div className="row">
                  <button
                    title="Edit workflow"
                    aria-label={'Edit ' + w.name}
                    className="icon"
                    onClick={() => open(w, local)}
                  >
                    <Pencil />
                  </button>
                  <button
                    title="Export workflow"
                    aria-label={'Export ' + w.name}
                    className="icon"
                    onClick={() =>
                      download(
                        new Blob([JSON.stringify(w, null, 2)], { type: 'application/json' }),
                        stem(w.name) + '.json',
                      )
                    }
                  >
                    <Download />
                  </button>
                  {local && (
                    <button
                      title="Delete"
                      aria-label={'Delete ' + w.name}
                      className="icon"
                      onClick={() => remove(w.name)}
                    >
                      <Trash2 />
                    </button>
                  )}
                </div>
              </div>
              <h3>{w.name}</h3>
              <p>
                {w.steps
                  .map((s) => stepNames[s.type] + (s.type === 'compress' ? ' (' + s.mb + ' MB)' : ''))
                  .join(' → ')}
              </p>
              <button className="secondary" onClick={() => run(w)}>
                Use workflow <ArrowRight size={16} />
              </button>
            </article>
          ))}
        </div>
      </section>
    )
  }
  return (
    <main className="shell workflows" tabIndex={-1}>
      <div className="line wrap">
        <div>
          <h1>Workflows</h1>
          <p>Save repeatable steps in this browser. Your files stay separate.</p>
        </div>
        <div className="row">
          <button className="secondary" onClick={() => file.current?.click()}>
            <Upload size={17} />
            Import
          </button>
          <button
            className="primary"
            onClick={() => open({ version: 1, name: '', steps: [stepChoices[0]] })}
          >
            <Plus size={18} />
            New workflow
          </button>
          <input
            ref={file}
            type="file"
            hidden
            accept=".json"
            onChange={async (e) => {
              const item = e.target.files?.[0]
              e.target.value = ''
              if (!item) return
              try {
                open(workflowSchema.parse(JSON.parse(await item.text())))
              } catch {
                report(
                  'Invalid or incompatible workflow. Import a version 1 FileKit configuration with supported steps.',
                )
              }
            }}
          />
        </div>
      </div>
      {error && !edit && <p role="alert">{error}</p>}
      {saved.length > 0 && section('Saved on this device', saved, true)}
      {section('Templates', templates, false)}
      {erase && (
        <Modal title="Delete saved workflow?" close={() => remove(undefined)}>
          <p>{erase}</p>
          <button
            className="primary"
            onClick={async () => {
              try {
                await deleteRecipe(erase)
                reload()
              } catch {
                fail('Unable to delete this workflow.')
              }
              remove(undefined)
            }}
          >
            Delete
          </button>
        </Modal>
      )}
      {edit && (
        <Modal
          title={existing ? 'Edit workflow' : 'Create workflow'}
          close={() => {
            setEdit(undefined)
            fail('')
          }}
        >
          <label>
            Workflow name
            <input
              placeholder="Name your workflow"
              maxLength={90}
              value={edit.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
          </label>
          <div className="steps">
            {edit.steps.map((step, index) => (
              <div className="step" key={index}>
                <div className="line">
                  <b>
                    {index + 1}. {stepNames[step.type]}
                  </b>
                  <div className="row">
                    {[-1, 1].map((n) => (
                      <button
                        key={n}
                        disabled={!edit.steps[index + n]}
                        className="icon"
                        aria-label={n === 1 ? 'Move down' : 'Move up'}
                        onClick={() => {
                          const steps = [...edit.steps]
                          steps.splice(index + n, 0, ...steps.splice(index, 1))
                          setEdit({ ...edit, steps })
                        }}
                      >
                        {n === 1 ? <ArrowDown /> : <ArrowUp />}
                      </button>
                    ))}
                    <button className="icon" aria-label="Remove step" onClick={() => update(index)}>
                      <Trash2 />
                    </button>
                  </div>
                </div>
                {step.type === 'compress' && (
                  <label>
                    Maximum MB
                    <input
                      type="number"
                      min=".001"
                      step="any"
                      value={step.mb || ''}
                      onChange={(e) => update(index, { ...step, mb: +e.target.value })}
                    />
                  </label>
                )}
                {step.type === 'resize' && (
                  <label>
                    Pixels
                    <input
                      type="number"
                      value={step.edge || ''}
                      onChange={(e) => update(index, { ...step, edge: +e.target.value })}
                    />
                  </label>
                )}
                {step.type === 'paper' && (
                  <select
                    aria-label="Paper size"
                    value={step.paper}
                    onChange={(e) =>
                      update(index, { ...step, paper: e.target.value as 'a4' | 'letter' })
                    }
                  >
                    <option value="a4">A4</option>
                    <option value="letter">Letter</option>
                  </select>
                )}
                {step.type === 'images' && (
                  <select
                    aria-label="Image format"
                    value={step.format}
                    onChange={(e) =>
                      update(index, { ...step, format: e.target.value as 'png' | 'jpeg' | 'webp' })
                    }
                  >
                    <option value="jpeg">JPEG</option>
                    <option value="png">PNG</option>
                    <option value="webp">WebP</option>
                  </select>
                )}
              </div>
            ))}
            <select
              aria-label="Add step"
              value=""
              onChange={(e) =>
                setEdit({ ...edit, steps: [...edit.steps, stepChoices[Number(e.target.value)]] })
              }
            >
              <option disabled value="">
                + Add step
              </option>
              {stepChoices.map((s, i) => (
                <option key={s.type} value={i}>
                  {stepNames[s.type]}
                </option>
              ))}
            </select>
          </div>
          <p>
            Steps apply to the current workspace, or to files you add next. You can review and undo
            changes before export.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button
              className="secondary"
              onClick={() => {
                const r = workflowSchema.safeParse(edit)
                if (r.success) {
                  setEdit(undefined)
                  run(r.data)
                } else fail(r.error.issues[0].message)
              }}
            >
              <Play size={16} />
              Use now
            </button>
            <button className="primary" onClick={save}>
              Save workflow
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
