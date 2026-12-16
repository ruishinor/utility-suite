import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, ChevronLeft, Download } from 'lucide-react'
import { bytes, originalPage, type Page } from '../model'
import { outputPage, paint, closePdf } from '../engine/read'
import { useSession } from '../state/session'
import { download } from '../state/recipes'
import { Modal } from './Modal'
export function Preview({
  file,
  page,
  small = false,
  zoom = 1,
  image = false,
  label,
}: {
  file: Blob
  page: Page
  small?: boolean
  zoom?: number
  image?: boolean
  label?: string
}) {
  const holder = useRef<HTMLDivElement>(null)
  const [active, show] = useState(!small)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!small || !holder.current) return
    const watcher = new IntersectionObserver(([entry]) => show(entry.isIntersecting), {
      rootMargin: '200px',
    })
    watcher.observe(holder.current)
    return () => watcher.disconnect()
  }, [small])
  useEffect(() => {
    const el = holder.current
    if (!active || !el) return
    const canvas = document.createElement('canvas')
    const controller = new AbortController()
    setFailed(false)
    el.replaceChildren()
    paint(
      file,
      page,
      canvas,
      small ? 180 : Math.min(3200, Math.round(1350 * zoom)),
      controller.signal,
      image,
    )
      .then(() => {
        if (!controller.signal.aborted) el.replaceChildren(canvas)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => {
      controller.abort()
      canvas.width = canvas.height = 1
      canvas.remove()
    }
  }, [active, zoom, page, file, small, image])
  return (
    <div
      className={'preview' + (small ? ' thumb' : '')}
      style={{ width: zoom * 100 + '%', height: small ? undefined : zoom * 100 + '%' }}
    >
      {failed ? <span role="status">Preview unavailable</span> : null}
      <div ref={holder} role="img" aria-label={label ?? ('Page ' + page.index + ' preview')} />
    </div>
  )
}
export function Results({ split }: { split: () => void }) {
  const { result: r, pages, sources, settings } = useSession()
  const [n, select] = useState(1)
  const [member, choose] = useState(0)
  const part = r?.members[member]
  const [output, setOutput] = useState<Page>()
  const [zoom, setZoom] = useState(1)
  const editedPage = part?.pages[n - 1]
  const before = useMemo(() => editedPage && originalPage(editedPage), [editedPage])
  const [outputFailed, setOutputFailed] = useState(false)
  useEffect(() => {
    let active = true
    setOutput(undefined)
    setOutputFailed(false)
    if (part)
      outputPage(part.blob, n)
        .then((page) => {
          if (active) setOutput(page)
        })
        .catch(() => { if (active) setOutputFailed(true) })
    return () => {
      active = false
    }
  }, [part, n])
  useEffect(
    () => () => {
      if (part) closePdf(part.blob)
    },
    [part],
  )
  if (!r || !part || !before) return null
  const close = () => useSession.setState({ result: undefined })
  const group = part.pages
  const source = sources.find((src) => src.id === before.source)!
  const single = r.count === 1
  const pdf = part.blob.type === 'application/pdf'
  const canSplit = pdf && r.unmet && r.members.some(m => m.pages.length > 1 && m.blob.size > settings.target * 1e6)
  return (
    <Modal wide title={r.unmet ? 'Target size not reached' : 'Ready to download'} close={close}>
      <p className="filename">
        {r.name} · {r.count > 1 ? r.count + ' files in ZIP · ' : null}
        {bytes(r.blob.size)} ({r.blob.size.toLocaleString()} bytes)
      </p>
      {!single && (
        <label>
          Review a file
          <select
            value={member}
            onChange={(e) => {
              choose(+e.target.value)
              select(1)
            }}
          >
            {r.members.map((m, i) => (
              <option key={i} value={i}>
                {m.name} · {bytes(m.blob.size)}
                {settings.compress && m.blob.size > settings.target * 1e6 ? ' · Above target' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {r.notes.length > 0 && (
        <details className="review-notes">
          <summary>Review changes and limitations ({r.notes.length})</summary>
          {r.notes.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </details>
      )}
      {settings.compress && (
        <p className={r.unmet ? 'warning' : 'success'}>
          {r.unmet ? 'At least one result exceeds ' : 'Within '}
          {settings.target} MB per file.{' '}
          {pdf || source.kind !== 'pdf'
            ? (pdf ? 'Before compression, this output was ' : 'Source image size was ') + bytes(part.originalSize) + '. '
            : ''}
          {r.unmet ? (canSplit ? 'Try one PDF per selected page, or change the quality setting.' : 'Change the quality setting or target, then review again.') : ''}
          {!single && ' The limit applies to each file, not the ZIP archive.'}
        </p>
      )}
      <div className="compare">
        <div>
          <b>Original page</b>
          <div className="proof">
            <Preview file={source.file} page={before} zoom={zoom} image={source.kind !== 'pdf'} label={'Before: page ' + before.index + ' preview'} />
          </div>
        </div>
        <div>
          <b>Exported page</b>
          <div className="proof">
            {outputFailed && <p role="status">Output preview unavailable. Open the downloaded copy in a document viewer to check it.</p>}
            {!output && !outputFailed && <p role="status">Preparing output preview…</p>}
            {output?.index === n && <Preview file={part.blob} page={output} zoom={zoom} image={!pdf} label={'After: page ' + n + ' preview'} />}
          </div>
        </div>
      </div>
      <div className="row proof-controls">
        {pdf && group.length > 1 && (
          <>
            <button
              aria-label="Previous page"
              className="icon"
              disabled={n === 1}
              onClick={() => select(n - 1)}
            >
              <ChevronLeft />
            </button>
            {n} of {group.length}
            <button
              className="icon"
              aria-label="Next page"
              disabled={n === group.length}
              onClick={() => select(n + 1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
        <select aria-label="Comparison zoom" value={zoom} onChange={(e) => setZoom(+e.target.value)}>
          {[1, 1.5, 2, 3].map((x) => (
            <option key={x} value={x}>
              {x * 100}%
            </option>
          ))}
        </select>
      </div>
      <div className="row wrap">
        {!single && (
          <button className="secondary" onClick={() => download(part.blob, part.name)}>
            Save selected file
          </button>
        )}
        {canSplit && (
          <button
            className="secondary"
            onClick={() => {
              close()
              split()
            }}
          >
            Split PDF
          </button>
        )}
        <button className="secondary" onClick={close}>
          Continue editing
        </button>
        <button className="primary" onClick={() => download(r.blob, r.name)}>
          <Download size={18} />
          Download<span className="download-kind" aria-hidden="true">{single ? '' : ' ZIP'}</span>
        </button>
      </div>
    </Modal>
  )
}
