import { useEffect, useState, useRef } from 'react'
import {
  ArrowLeft,
  Undo2,
  Redo2,
  RotateCw,
  Copy,
  Trash2,
  Plus,
  Upload,
  ShieldCheck,
  ArrowUp,
  ArrowDown,
  ZoomIn,
  ZoomOut,
  Crop,
  Eye,
  Grid2X2,
} from 'lucide-react'
import { useSession } from '../state/session'
import { byId } from '../tools'
import { editPages, move, dimensions, bytes, stepNames, describeExport, splitForRetry, type Page } from '../model'
import { Preview, Results } from './Preview'
import { ExportPanel } from './ExportPanel'
import { Modal } from './Modal'
type Props = {
  pick: () => void
  clear: () => void
  choose: (id: string) => void
  exportFiles: () => void
}
export function Workspace({ pick, clear, choose, exportFiles }: Props) {
  const state = useSession()
  const { pages, sources, ids, tool, recipe, past, future, change, select, history } = state
  const def = byId(tool)
  const title = recipe?.name ?? def?.title ?? 'Document workspace'
  const [zoom, setZoom] = useState(1)
  const [cropping, crop] = useState(tool === 'crop')
  useEffect(() => crop(tool === 'crop'), [tool])
  const [showLog, log] = useState(false)
  const [grid, setGrid] = useState(false)
  const dragging = useRef(-1)
  const index = Math.max(
    0,
    pages.findIndex((p) => p.id === ids.at(-1)),
  )
  const current = pages[index]
  const fileOf = (page: Page) => sources.find((f) => f.id === page.source)!
  function doEdit(action: 'rotate' | 'duplicate' | 'delete') {
    if (!pages.length || !ids.length || (action === 'delete' && ids.length === pages.length)) return
    change(
      { rotate: 'Rotate pages', duplicate: 'Duplicate pages', delete: 'Delete pages' }[action],
      editPages(pages, ids, action),
    )
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (
        e.defaultPrevented || e.isComposing || e.altKey ||
        !target?.closest('main.work') ||
        target.closest('input,textarea,select,[contenteditable=true],[role=dialog]') ||
        document.querySelector('[role=dialog]') ||
        !pages.length
      )
        return
      const cmd = e.metaKey || e.ctrlKey
      if (cmd && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        history(!e.shiftKey)
      }
      if (cmd && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        history(false)
      }
      if (cmd && e.key === 'a') {
        e.preventDefault()
        select(pages.map((p) => p.id))
      }
      if (!cmd && !e.shiftKey && !e.repeat && (e.key === 'Delete' || e.key === 'r')) {
        e.preventDefault()
        doEdit(e.key === 'Delete' ? 'delete' : 'rotate')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  if (!current)
    return (
      <main id="main" className="shell work-empty" tabIndex={-1}>
        <a className="back" href="#tools">
          <ArrowLeft size={17} />
          All tools
        </a>
        <section className="empty">
          {def ? (
            <span className={'tile' + (def.category === 'Images' ? ' image' : '')}>
              <def.icon size={28} />
            </span>
          ) : (
            <span className="tile">
              <Grid2X2 />
            </span>
          )}
          <h1>{title}</h1>
          <p>
            {def?.description ??
              (recipe
                ? recipe.steps.map((step) => stepNames[step.type]).join(' → ')
                : 'Add documents and images to start organizing your pages.')}
          </p>
          <div className="drop">
            <div className="drop-content">
              <h2>Drop files here</h2>
              <p>{def?.category === 'Images' ? 'JPG, PNG or WebP' : 'PDF, JPG, PNG or WebP'}</p>
              <button className="primary select" onClick={pick}>
                <Upload size={18} />
                Select files
              </button>
              <span>
                <ShieldCheck size={15} />
                Files stay on your device
              </span>
            </div>
          </div>
        </section>
      </main>
    )
  const src = fileOf(current)
  const dims = dimensions(current)
  const plan = describeExport(pages, state.settings)
  const cannotExport = !state.name.trim() || Boolean(plan.error) || sources.some(source => source.blocked && pages.some(page => page.source === source.id))
  function reposition(from: number, to: number) {
    if (from === to || from < 0) return
    change('Move page', move(pages, from, to))
    select([pages[from].id])
  }
  const toggles = (id: string) =>
    select(ids.includes(id) ? (ids.length === 1 ? [id] : ids.filter((v) => v !== id)) : [...ids, id])
  const gridItems = pages.map((p, i) => {
    const s = fileOf(p)
    return (
      <div
        className={'page-item' + (ids.includes(p.id) ? ' selected' : '')}
        key={p.id}
        draggable
        onDragStart={(e) => {
          dragging.current = i
          e.dataTransfer.setData('text/plain', String(i))
          e.dataTransfer.effectAllowed = 'move'
        }}
        onDragOver={(e) => {
          if (dragging.current >= 0) e.preventDefault()
        }}
        onDragEnd={() => (dragging.current = -1)}
        onDrop={(e) => {
          if (dragging.current >= 0) {
            e.preventDefault()
            reposition(dragging.current, i)
            dragging.current = -1
          }
        }}
      >
        <button
          aria-label={'Page ' + (i + 1) + ' from ' + s.file.name}
          aria-current={p.id === current.id ? 'true' : undefined}
          onClick={(e) => {
            if (e.shiftKey)
              select(pages.slice(Math.min(index, i), Math.max(index, i) + 1).map((p) => p.id))
            else if (e.ctrlKey || e.metaKey) toggles(p.id)
            else select([p.id])
          }}
          onDoubleClick={() => setGrid(false)}
        >
          <Preview file={s.file} page={p} image={s.kind !== 'pdf'} small />
          <b>{i + 1}</b>
        </button>
        <label className="page-select">
          <input
            type="checkbox"
            aria-label={'Select page ' + (i + 1)}
            checked={ids.includes(p.id)}
            onChange={() => toggles(p.id)}
          />
          <span>Select</span>
        </label>
      </div>
    )
  })
  return (
    <main id="main" className="work shell" tabIndex={-1}>
      <div className="line wrap doc-title">
        <div className="row">
          <a aria-label="All tools" className="icon" href="#tools">
            <ArrowLeft />
          </a>
          <div>
            <h1>{title}</h1>
            <p>
              {pages.length} {pages.length === 1 ? 'page' : 'pages'} ·{' '}
              {bytes(sources.reduce((n, s) => n + s.file.size, 0))} imported · Originals unchanged
            </p>
          </div>
        </div>
        <div className="row wrap">
          <button className="text-btn" onClick={clear}>
            Clear session
          </button>
          <button className="secondary" onClick={pick}>
            <Plus size={17} />
            Add files
          </button>
          <button className="primary" disabled={cannotExport} onClick={exportFiles}>
            Export
          </button>
        </div>
      </div>
      {recipe && (
        <p className="recipe-note">
          Workflow steps · {recipe.steps.map((s) => stepNames[s.type]).join(' → ')}
        </p>
      )}
      <div className="work-layout">
        <section className="editor panel">
          <div className="toolbar">
            <button
              title="Undo (Ctrl/⌘ Z)"
              aria-label="Undo"
              disabled={!past.length}
              onClick={() => history(true)}
            >
              <Undo2 />
            </button>
            <button
              title="Redo"
              aria-label="Redo"
              disabled={!future.length}
              onClick={() => history(false)}
            >
              <Redo2 />
            </button>
            <i />
            <button aria-keyshortcuts="R" onClick={() => doEdit('rotate')}>
              <RotateCw />
              Rotate
            </button>
            <button onClick={() => doEdit('duplicate')}>
              <Copy />
              Duplicate
            </button>
            <button aria-pressed={cropping} onClick={() => crop(!cropping)}>
              <Crop />
              Crop
            </button>
            <button aria-keyshortcuts="Delete" disabled={ids.length === pages.length} onClick={() => doEdit('delete')}>
              <Trash2 />
              Delete
            </button>
            <button aria-pressed={grid} onClick={() => setGrid(!grid)}>
              {grid ? <Eye /> : <Grid2X2 />}
              {grid ? 'Preview' : 'Grid'}
            </button>
          </div>
          {cropping && (
            <div className="crop-control">
              <label>
                Trim each margin by{' '}
                <select
                  aria-label="Crop margins"
                  value={current.crop}
                  onChange={(e) =>
                    change('Crop pages', editPages(pages, ids, { crop: +e.target.value }))
                  }
                >
                  {[0, 1, 2, 3, 4, 5, 7, 10, 12, 15, 20, 25, 30, 35, 40].map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </select>
              </label>
              <span>Applies to {ids.length} selected</span>
            </div>
          )}
          <div className="page-actions">
            <button
              className="text-btn"
              onClick={() => select(ids.length === pages.length ? [current.id] : pages.map((p) => p.id))}
            >
              {ids.length === pages.length && pages.length > 1 ? 'Select one' : 'Select all'}
            </button>
            <span role="status">{ids.length} selected</span>
            <button
              className="icon"
              disabled={index === 0}
              title="Move page earlier"
              aria-label="Move page earlier"
              onClick={() => reposition(index, index - 1)}
            >
              <ArrowUp />
            </button>
            <button
              className="icon"
              disabled={index === pages.length - 1}
              title="Move page later"
              aria-label="Move page later"
              onClick={() => reposition(index, index + 1)}
            >
              <ArrowDown />
            </button>
            <button className="text-btn" onClick={() => log(true)}>
              History ({past.length})
            </button>
          </div>
          <div className={'stage' + (grid ? ' grid-mode' : '')}>
            <div className="rail">{gridItems}</div>
            {!grid && (
              <div className="viewer">
                <div className="paper-space">
                  <Preview file={src.file} page={current} zoom={zoom} image={src.kind !== 'pdf'} />
                </div>
                <div className="status" aria-live="polite">
                  <div>
                    <b title={src.file.name}>{src.file.name}</b>
                    <span>
                      Page {index + 1} of {pages.length} · {Math.round(dims.width)} ×{' '}
                      {Math.round(dims.height)}{' '}
                      {src.kind === 'pdf' || current.paper !== 'original' ? 'pt' : 'px'}
                    </span>
                  </div>
                  <button
                    className="icon"
                    aria-label="Zoom out"
                    disabled={zoom <= 0.5}
                    onClick={() => setZoom(zoom - 0.25)}
                  >
                    <ZoomOut />
                  </button>
                  <button className="text-btn" onClick={() => setZoom(1)}>
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    className="icon"
                    aria-label="Zoom in"
                    disabled={zoom >= 3}
                    onClick={() => setZoom(zoom + 0.25)}
                  >
                    <ZoomIn />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
        <ExportPanel key={tool} choose={choose} run={exportFiles} />
      </div>
      {showLog && (
        <Modal title="Session history" close={() => log(false)}>
          <ol>
            {[...past, state].map((f, i) => (
              <li key={i}>
                {f.label} · {f.pages.length} pages
              </li>
            ))}
          </ol>
          <div className="row">
            <button className="secondary" disabled={!past.length} onClick={() => history(true)}>
              Undo
            </button>
            <button className="secondary" disabled={!future.length} onClick={() => history(false)}>
              Redo
            </button>
          </div>
        </Modal>
      )}
      {state.result && <Results split={() => {
        const current = useSession.getState()
        current.change('Split export into single-page files', current.pages, splitForRetry(current.pages, current.settings))
      }} />}
    </main>
  )
}
