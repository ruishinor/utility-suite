import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { bytes, warnings, editPages, describeExport, type Settings } from '../model'
import { useSession } from '../state/session'
import { byId, tools } from '../tools'
export function ExportPanel({ choose, run }: { choose: (id: string) => void; run: () => void }) {
  const state = useSession()
  const { settings: s, configure: patch, pages, sources, ids, tool, change } = state
  const [inspect, tab] = useState(tool === 'inspect')
  const active = sources.filter((f) => pages.some((p) => p.source === f.id))
  const notes = warnings(state, s)
  const current = pages.find((p) => p.id === ids.at(-1)) ?? pages[0]
  const imageOnly = active.every((f) => f.kind !== 'pdf')
  const blocked = active.find((source) => source.blocked)
  const plan = describeExport(pages, s)
  const hasPersonal = active.some((f) => f.properties.Author || f.properties.Creator)
  const mixedSizes = new Set(pages.map((p) => p.width + 'x' + p.height)).size > 1
  const suggest = imageOnly
    ? ['image-pdf', 'resize-image', 'convert-image', 'compress-image']
    : [
        ...(mixedSizes ? ['paper'] : []),
        ...(hasPersonal ? ['metadata'] : []),
        'organize',
        ...(pages.length > 1 ? ['split'] : []),
        'compress',
        'pdf-image',
        ...(!hasPersonal ? ['metadata'] : []),
      ]
  return (
    <aside className="panel export">
      <div className="line section-tabs">
        <button aria-pressed={!inspect} onClick={() => tab(false)}>
          Settings
        </button>
        <button aria-pressed={inspect} onClick={() => tab(true)}>
          Inspect
        </button>
      </div>
      {inspect ? (
        <div className="inspect">
          {active.map((f) => (
            <details key={f.id} open={active.length === 1 || f.id === current.source}>
              <summary>{f.file.name}</summary>
              <dl>
                {Object.entries({ Size: bytes(f.file.size), ...f.properties }).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {f.blocked && <p className="warning">{f.blocked}</p>}
              {f.risks.map((r) => (
                <p key={r}>{r}</p>
              ))}
            </details>
          ))}
          <p>These checks cannot guarantee safety, integrity or accessibility.</p>
          <button className="secondary" onClick={() => tab(false)}>
            Export settings <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="options">
          <label>
            Quick tool
            <select
              value={byId(tool) ? tool : ''}
              onChange={(e) => choose(e.target.value || 'workspace')}
            >
              <option value="">Document workspace</option>
              {tools
                .filter((t) => imageOnly || t.category !== 'Images')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
          </label>
          {tool === 'workspace' && (
            <div>
              <h4>Suggested for your files</h4>
              {!imageOnly && (
                <p className="tip">
                  {[
                    mixedSizes ? 'Mixed page sizes' : '',
                    hasPersonal ? 'Author or creator information detected' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <div className="suggestions">
                {suggest.map((id) => (
                  <button key={id} onClick={() => choose(id)}>
                    {byId(id)!.title}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label>
            File name
            <input
              value={state.name}
              maxLength={90}
              onChange={(e) => useSession.setState({ name: e.target.value })}
            />
          </label>
          <label>
            Output format
            <select
              value={s.format}
              onChange={(e) =>
                patch({
                  format: e.target.value as Settings['format'],
                  compress: e.target.value !== 'png' && s.compress,
                  split: 'none',
                })
              }
            >
              <option value="pdf">PDF document</option>
              <option value="jpeg">JPEG images</option>
              <option value="png">PNG images</option>
              <option value="webp">WebP images</option>
            </select>
          </label>
          {s.format === 'pdf' ? (
            <>
              <label>
                Page size
                <select
                  value={pages.every((p) => p.paper === current.paper) ? current.paper : 'mixed'}
                  onChange={(e) =>
                    change(
                      'Fit to paper',
                      editPages(
                        pages,
                        pages.map((p) => p.id),
                        { paper: e.target.value as 'original' | 'a4' | 'letter' },
                      ),
                    )
                  }
                >
                  <option value="mixed" disabled>
                    Mixed
                  </option>
                  <option value="original">Keep original sizes</option>
                  <option value="a4">Fit to A4</option>
                  <option value="letter">Fit to US Letter</option>
                </select>
              </label>
              <label>
                Split output
                <select
                  value={s.split}
                  onChange={(e) => patch({ split: e.target.value as Settings['split'], ranges: '' })}
                >
                  <option value="none">One document</option>
                  <option value="every">One file per page</option>
                  <option value="groups">Custom groups</option>
                </select>
              </label>
            </>
          ) : (
            <>
              {!imageOnly && (
                <label>
                  PDF resolution (DPI)
                  <input
                    type="number"
                    min="36"
                    max="600"
                    value={s.dpi || ''}
                    onChange={(e) => patch({ dpi: +e.target.value })}
                  />
                </label>
              )}
              <label>
                Longest edge (px)
                <input
                  type="number"
                  min="1"
                  max="16000"
                  placeholder="Original dimensions"
                  value={s.maxEdge || ''}
                  onChange={(e) => patch({ maxEdge: +e.target.value })}
                />
              </label>
            </>
          )}
          {s.split !== 'every' && (
            <div className="range-field">
              <label>
                {s.split === 'groups' ? 'Groups separated by semicolons' : 'Pages to export'}
                <input
                  placeholder={s.split === 'groups' ? '1-3; 4,6; 5' : 'All pages'}
                  aria-invalid={Boolean(plan.error)}
                  aria-describedby="range-help"
                  value={s.ranges}
                  onChange={(e) => patch({ ranges: e.target.value })}
                />
              </label>
              <p id="range-help" className={plan.error ? 'warning' : 'field-hint'}>
                {plan.error || (s.split === 'groups'
                  ? 'Separate output files with semicolons. Example: 1-3; 4,6.'
                  : 'Use current page numbers, for example 1,3-5. Blank means all pages.')}
              </p>
              {s.split === 'none' && (
                <button
                  className="small-link"
                  type="button"
                  onClick={() =>
                    patch({
                      ranges: pages.flatMap((p, i) => (ids.includes(p.id) ? [i + 1] : [])).join(', '),
                    })
                  }
                >
                  Use selected pages
                </button>
              )}
              {s.ranges && s.split === 'none' && (
                <button className="small-link" type="button" onClick={() => patch({ ranges: '' })}>
                  Use all pages
                </button>
              )}
            </div>
          )}
          {s.format === 'pdf' && (
            <label className="check">
              <input
                type="checkbox"
                checked={s.remove}
                onChange={(e) => patch({ remove: e.target.checked })}
              />
              Remove metadata
            </label>
          )}
          {s.format !== 'png' && (
            <label className="check">
              <input
                type="checkbox"
                checked={s.compress}
                onChange={(e) => patch({ compress: e.target.checked })}
              />
              Compress to a target
            </label>
          )}
          {s.compress && (
            <>
              <label>
                Maximum MB per file
                <input
                  type="number"
                  min=".001"
                  step="any"
                  value={s.target || ''}
                  onChange={(e) => patch({ target: +e.target.value })}
                />
              </label>
              <label>
                Compression priority
                <select
                  value={s.quality}
                  onChange={(e) => patch({ quality: e.target.value as Settings['quality'] })}
                >
                  <option value="high">Preserve quality</option>
                  <option value="balanced">Balanced</option>
                  <option value="small">Smaller size</option>
                </select>
              </label>
              <p>Best effort. Text and vectors stay intact in PDFs.</p>
            </>
          )}
          {notes.length > 0 && (
            <div className="warning">
              {notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          )}
          {blocked && <p className="warning">{blocked.blocked}</p>}
          {!plan.error && (
            <p className="export-plan" role="status">
              {plan.pageCount} {plan.pageCount === 1 ? 'page' : 'pages'} · {plan.count} {plan.count === 1 ? 'file' : 'files'}
              {plan.count > 1 ? ' · ZIP download' : ''}
            </p>
          )}
          <button className="primary" disabled={!!blocked || !state.name.trim() || Boolean(plan.error)} onClick={run}>
            Review export <ArrowRight size={18} />
          </button>
          <small>
            <ShieldCheck size={15} />
            On this device only
          </small>
        </div>
      )}
    </aside>
  )
}
