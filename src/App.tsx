import { useEffect, useState, useRef } from 'react'
import {
  Blocks,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
  Download,
  AppWindow,
  Grid2X2,
  ShieldCheck,
  Check,
  Upload,
  ArrowRight,
  FolderOpen,
  WifiOff,
} from 'lucide-react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { Home } from './components/Home'
import { Workspace } from './components/Workspace'
import { Workflows } from './components/Workflows'
import { Modal } from './components/Modal'
import { FAQ } from './components/FAQ'
import { useSession } from './state/session'
import { byId } from './tools'
import { revokeDownloads } from './state/recipes'
import { inspect, release } from './engine/read'
import { runJob } from './engine/export'
import { useOfflineStatus } from './offline'
import { stem, type DocumentSession, type WorkflowDefinition } from './model'
type InstallEvent = Event & { prompt: () => Promise<void> }
type Notice = { title: string; text: string }
type ThemeMode = 'light' | 'dark' | 'system'
type ColourPreset = 'slate' | 'burgundy'
const modes = ['light', 'dark', 'system'] as const
const presets = [
  ['slate', 'Slate & Blue'],
  ['burgundy', 'Services Burgundy'],
] as const
function route() {
  const hash = location.hash.slice(1)
  if (!hash || hash === 'tools') return 'tools'
  if (hash === 'workspace' || hash === 'workflows' || (hash.startsWith('tool/') && byId(hash.slice(5)))) return hash
  return useSession.getState().pages.length ? 'workspace' : 'tools'
}
function readTheme(): ThemeMode {
  try {
    const value = localStorage.getItem('theme')
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}
function readPreset(): ColourPreset {
  try {
    return localStorage.getItem('colourPreset') === 'burgundy' ? 'burgundy' : 'slate'
  } catch {
    return 'slate'
  }
}
const nav = [
  ['tools', 'Tools', Grid2X2],
  ['workspace', 'Workspace', AppWindow],
  ['workflows', 'Workflows', Blocks],
] as const
export function App() {
  const [view, setView] = useState(route)
  const previousView = useRef(view)
  const [theme, setTheme] = useState(readTheme)
  const [preset, setPreset] = useState(readPreset)
  const [appearanceWarning, setAppearanceWarning] = useState(false)
  const [modal, setModal] = useState('')
  const [message, notify] = useState<Notice>()
  const [prompt, setPrompt] = useState<InstallEvent>()
  const offline = useOfflineStatus()
  const [drag, setDrag] = useState(false)
  const [busy, report] = useState<{ message: string; percent: number }>()
  const picker = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const s = useSession()
  function go(next: string) {
    location.hash = next
    setView(next)
    window.scrollTo(0, 0)
  }
  function choose(id: string, workflow?: WorkflowDefinition) {
    s.choose(id, workflow)
    go(id === 'workflow' || id === 'workspace' ? 'workspace' : 'tool/' + id)
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.preset = preset
    const system = window.matchMedia('(prefers-color-scheme: dark)')
    function updateChrome() {
      const dark = theme === 'dark' || (theme === 'system' && system.matches)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#101821' : '#f1f4f7')
    }
    updateChrome()
    system.addEventListener('change', updateChrome)
    try {
      localStorage.setItem('theme', theme)
      localStorage.setItem('colourPreset', preset)
      setAppearanceWarning(false)
    } catch {
      setAppearanceWarning(true)
    }
    return () => system.removeEventListener('change', updateChrome)
  }, [theme, preset])
  useEffect(() => {
    function sync() {
      const next = route()
      if (location.hash && location.hash !== '#' + next) window.history.replaceState(null, '', '#' + next)
      const tool = next.split('/')[1]
      const state = useSession.getState()
      if (next.startsWith('tool/') && byId(tool) && tool !== state.tool) state.choose(tool)
      setView(next)
      window.scrollTo(0, 0)
    }
    sync()
    function install(e: Event) {
      e.preventDefault()
      setPrompt(e as InstallEvent)
    }
    window.addEventListener('beforeinstallprompt', install)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('beforeinstallprompt', install)
      window.removeEventListener('hashchange', sync)
    }
  }, [])
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (useSession.getState().pages.length) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', before)
    return () => window.removeEventListener('beforeunload', before)
  }, [])
  async function work(
    job: (signal: AbortSignal, progress: (message: string, n: number) => void) => Promise<void>,
  ) {
    if (controller.current) return
    const abort = new AbortController()
    controller.current = abort
    const progress = (message: string, percent: number) => {
      if (!abort.signal.aborted) report({ message, percent })
    }
    progress('Reading files', 1)
    try {
      // A terminated PDF.js worker can leave an in-flight read pending.
      // Release the UI on cancellation without waiting for a worker reply.
      const cancelled = new Promise<never>((_, reject) => {
        abort.signal.addEventListener('abort', () => reject(abort.signal.reason), { once: true })
      })
      await Promise.race([job(abort.signal, progress), cancelled])
    } catch (e) {
      if (!abort.signal.aborted)
        notify({
          title: 'Unable to finish',
          text: e instanceof Error ? e.message : 'Try a smaller file.',
        })
    } finally {
      controller.current = null
      report(undefined)
      const session = useSession.getState()
      release([...session.sources.map((f) => f.file), ...(session.result ? [session.result.blob] : [])])
    }
  }
  function intake(files: File[]) {
    if (!files.length || modal || message || document.querySelector('[role=dialog]')) return
    const home = view === 'tools' || view === 'workflows'
    void work(async (signal, progress) => {
      const doc: DocumentSession = { sources: [], pages: [] },
        errors: string[] = []
      for (const [i, file] of files.entries()) {
        signal.throwIfAborted()
        progress('Opening file ' + (i + 1) + ' of ' + files.length, Math.floor((100 * i) / files.length))
        try {
          const { source, pages } = await inspect(file, signal, progress)
          if (!home && byId(s.tool)?.category === 'Images' && source.kind === 'pdf')
            throw Error('Select an image here. Use PDF to images to convert PDFs.')
          doc.sources.push(source)
          doc.pages.push(...pages)
        } catch (e) {
          errors.push(
            'File ' + (i + 1) + ' — ' + (e instanceof Error ? e.message : 'Could not read this file.'),
          )
        }
      }
      signal.throwIfAborted()
      if (doc.pages.length) {
        if (home && (!s.pages.length || s.tool !== 'workspace')) s.choose('workspace')
        s.add(doc)
        if (!s.name)
          useSession.setState({
            name: doc.sources.length > 1 ? 'Combined' : stem(doc.sources[0].file.name) + '-edited',
          })
        if (home) go('workspace')
      }
      if (errors.length)
        notify({
          title: doc.pages.length ? 'Some files were skipped' : 'Could not open files',
          text: errors.join('\n'),
        })
    })
  }
  useEffect(() => {
    function drop(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        setDrag(false)
        intake(Array.from(e.dataTransfer.files))
      }
    }
    function over(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files') && !modal && !busy) {
        e.preventDefault()
        setDrag(true)
      }
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget) setDrag(false)
    }
    function paste(e: ClipboardEvent) {
      if (e.clipboardData?.files.length) intake(Array.from(e.clipboardData.files))
    }
    window.addEventListener('drop', drop)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('paste', paste)
    }
  })
  function pick() {
    picker.current?.click()
  }
  function exportFiles() {
    // Snapshot the current store at the command boundary, not a render closure.
    // An input event may have updated the store immediately before activation.
    const current = useSession.getState()
    void work(async (signal, progress) => {
      const result = await runJob(
        { session: { pages: current.pages, sources: current.sources }, settings: current.settings, name: current.name },
        signal,
        progress,
      )
      signal.throwIfAborted()
      useSession.setState({ result })
    })
  }
  useEffect(() => {
    if (view.startsWith('tool/') && s.pages.length && view !== 'tool/' + s.tool) {
      const next = byId(s.tool) ? 'tool/' + s.tool : 'workspace'
      window.history.replaceState(null, '', '#' + next)
      setView(next)
    }
  }, [s.tool])
  useEffect(() => {
    if (previousView.current === view) return
    previousView.current = view
    if (!document.querySelector('[role=dialog]'))
      document.getElementById('main')?.focus({ preventScroll: true })
  }, [view])
  const workspace = view === 'workspace' || view.startsWith('tool/')
  const Theme = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor
  return (
    <>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="site-head">
        <div className="shell top">
          <a href="#tools" className="brand">
            <img src="./filekit.svg" alt="" width="41" height="41" />
            FileKit
          </a>
          <nav aria-label="Main">
            {nav.map(([key, title, Icon]) => (
              <a
                key={key}
                href={'#' + key}
                aria-current={(workspace ? 'workspace' : view) === key ? 'page' : undefined}
              >
                <Icon size={18} />
                {title}
                {key === 'workspace' && s.pages.length > 0 && <i />}
              </a>
            ))}
          </nav>
          <div className="actions">
            <Menu.Root>
              <Menu.Trigger className="secondary appearance-trigger" aria-label="Appearance" title="Choose colour preset and light or dark mode">
                <Theme size={17} aria-hidden="true" />
                <span>Appearance</span>
                <span className={'preset-swatch ' + preset} aria-hidden="true" />
                <ChevronDown size={15} aria-hidden="true" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content className="menu" sideOffset={10} align="end">
                  <Menu.Label className="menu-label">Colour preset</Menu.Label>
                  <Menu.RadioGroup value={preset} aria-label="Colour preset" onValueChange={(value) => setPreset(value === 'burgundy' ? 'burgundy' : 'slate')}>
                    {presets.map(([value, name]) => (
                      <Menu.RadioItem key={value} value={value}>
                        <span className="preset-option"><span className={'preset-swatch ' + value} aria-hidden="true" />{name}</span>
                        <Menu.ItemIndicator><Check size={16} /></Menu.ItemIndicator>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                  <Menu.Separator className="menu-separator" />
                  <Menu.Label className="menu-label">Appearance mode</Menu.Label>
                  <Menu.RadioGroup value={theme} aria-label="Appearance mode" onValueChange={(value) => setTheme(value === 'light' || value === 'dark' ? value : 'system')}>
                    {modes.map((t) => (
                      <Menu.RadioItem key={t} value={t}>
                        {t[0].toUpperCase() + t.slice(1)}
                        <Menu.ItemIndicator><Check size={16} /></Menu.ItemIndicator>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                  {appearanceWarning && <Menu.Label className="menu-label appearance-warning">Browser storage unavailable. Changes are temporary.</Menu.Label>}
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
            <button className="secondary install" aria-label="Install app" title="Install app" onClick={() => setModal('install')}>
              <Download size={17} aria-hidden="true" />
              <span>Install app</span>
            </button>
          </div>
        </div>
      </header>
      <input
        ref={picker}
        hidden
        type="file"
        multiple
        aria-label="Choose documents"
        accept={
          workspace && byId(s.tool)?.category === 'Images'
            ? 'image/jpeg,image/png,image/webp'
            : '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp'
        }
        onChange={(e) => {
          intake(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      {workspace ? (
        <Workspace
          choose={choose}
          pick={pick}
          clear={() => setModal('clear')}
          exportFiles={exportFiles}
        />
      ) : view === 'workflows' ? (
        <Workflows
          run={(recipe) => choose('workflow', recipe)}
          report={(text) => notify({ title: 'Workflow', text })}
        />
      ) : (
        <Home go={go} choose={choose} pick={pick} />
      )}
      <footer className="shell product-footer">
        <div className="footer-utilities" aria-label="Product information">
          <button onClick={() => setModal('faq')}>FAQ</button>
          <button onClick={() => setModal('privacy')}>
            <ShieldCheck size={16} />
            Privacy &amp; local processing
          </button>
          <button onClick={() => { offline.refresh(); setModal('install') }}>
            <WifiOff size={15} />
            {offline.status === 'ready' ? 'Ready offline' : offline.status === 'unavailable' ? 'Offline unavailable' : 'Offline setup'}
          </button>
          <a href="https://github.com/ruishinor/utility-suite" target="_blank" rel="noreferrer">
            Open source <ArrowRight size={15} />
          </a>
        </div>
        <div className="footer-product">
          <p>A product by <a href="https://holf.services/" target="_blank" rel="noreferrer">Holf Services</a></p>
          <div className="footer-links">
            <a href="https://holf.services/en/simpleutility/" target="_blank" rel="noreferrer">More tools</a>
            <a href="https://holf.services/en/contact/" target="_blank" rel="noreferrer">Get in touch <ArrowRight size={15} /></a>
          </div>
        </div>
      </footer>
      {drag && (
        <div className="drag-cover">
          <Upload />
          Drop to add files
        </div>
      )}
      {busy && (
        <Modal title="Processing files">
          <progress max="100" value={busy.percent} aria-label="Processing files" aria-valuetext={busy.message + ' · ' + busy.percent + '%'} />
          <p role="status">{busy.message}. Processing on this device.</p>
          <button className="secondary" onClick={() => controller.current?.abort()}>
            Cancel
          </button>
        </Modal>
      )}
      {message && (
        <Modal title={message.title} description={message.text} close={() => notify(undefined)}>
          <button className="secondary" onClick={() => notify(undefined)}>
            Close
          </button>
        </Modal>
      )}
      {modal === 'clear' && (
        <Modal title="Clear this session?" close={() => setModal('')}>
          <p>
            Remove open files, previews and editing history from FileKit. Your originals, downloads and
            saved workflows will stay where they are.
          </p>
          <div className="row">
            <button className="secondary" onClick={() => setModal('')}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                release()
                revokeDownloads()
                s.clear()
                setModal('')
                go('tools')
              }}
            >
              Clear session
            </button>
          </div>
        </Modal>
      )}
      {modal === 'install' && (
        <Modal title="Use FileKit offline" close={() => setModal('')}>
          <p>
            {offline.status === 'ready'
              ? 'The app and processing engines were found in the offline cache. Browser storage can be cleared later; check again before disconnecting.'
              : offline.status === 'unavailable'
                ? 'The offline cache is not ready. You can still use FileKit online. Check your browser storage settings and reload when connected; save or finish open documents first.'
                : 'Connect to the internet and keep FileKit open while your browser saves the app. Offline use requires a browser that supports service workers and enough storage.'}
          </p>
          <h3>Install on your device</h3>
          <p>
            In Chrome or Edge, open the browser menu and choose Install FileKit or Add to Home screen. On
            iPhone or iPad, open Safari’s Share menu and select Add to Home Screen.
          </p>
          {prompt && (
            <button
              className="primary"
              onClick={() => {
                void prompt.prompt()
                setPrompt(undefined)
              }}
            >
              Install FileKit
            </button>
          )}
        </Modal>
      )}
      {modal === 'faq' && (
        <Modal title="Frequently asked questions" close={() => setModal('')}>
          <FAQ />
        </Modal>
      )}
      {modal === 'privacy' && (
        <Modal title="Your files stay here" close={() => setModal('')}>
          <p>
            FileKit processes files in this browser. No uploads, account, analytics or remote conversion
            services. The browser downloads application assets from this site.
          </p>
          <p>
            File data and history live in this tab until you clear the session or reload. Favorites,
            appearance preferences, saved workflow settings and offline app assets can persist in this browser. Clear site
            data to remove them.
          </p>
          <p>
            Inspection is limited. It cannot certify security, accessibility or compliance. Review your
            output before sharing it.
          </p>
          {s.pages.length > 0 && (
            <button className="secondary" onClick={() => setModal('clear')}>
              <FolderOpen size={16} />
              Clear session
            </button>
          )}
        </Modal>
      )}
    </>
  )
}
