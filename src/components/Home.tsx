import { useState, useRef, useEffect } from 'react'
import { Search, Star, Upload, ShieldCheck, X, ArrowRight } from 'lucide-react'
import { Artwork } from './Art'
import { matchTools } from '../tools'
import { useSession } from '../state/session'
export function Home({
  choose,
  pick,
  go,
}: {
  choose: (id: string) => void
  pick: () => void
  go: (route: string) => void
}) {
  const [filter, setFilter] = useState('All tools')
  const [query, setQuery] = useState('')
  const [favorites, fav] = useState<string[]>(() => {
    try {
      const f = JSON.parse(localStorage.getItem('favorites') ?? '[]')
      if (Array.isArray(f)) return f
    } catch {}
    return []
  })
  const [favoriteWarning, setFavoriteWarning] = useState(false)
  const count = useSession((s) => s.pages.length)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function focus(e: KeyboardEvent) {
      const target = e.target instanceof HTMLElement ? e.target : null
      if (e.key === '/' && !e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey &&
          target?.closest('.home') && !target.closest('input,textarea,select,[contenteditable=true],[role=dialog]') &&
          !document.querySelector('[role=dialog]')) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', focus)
    return () => window.removeEventListener('keydown', focus)
  }, [])
  const matches = matchTools(query)
  const visible = matches.filter(
    (t) =>
      filter === 'All tools' ||
      (filter === 'Favorites' ? favorites.includes(t.id) : t.category === filter),
  )
  return (
    <main id="main" className="shell home" tabIndex={-1}>
      <section className="hero">
        <h1>
          Your files. Your{' '}
          <span>
            tools.
            <svg viewBox="0 0 136 13" preserveAspectRatio="none" aria-hidden="true">
              <path fill="currentColor" d="M2 10Q48-5 129 5Q138 7 131 10Q56 5 6 13Q0 13 2 10" />
            </svg>
          </span>
        </h1>
        <p>Free PDF and image tools. No uploads, no sign-ups.</p>
      </section>
      <section className="drop" aria-label="Open files">
        <Artwork />
        <div className="drop-content">
          <h2>Drop files here</h2>
          <p>PDF, JPG, PNG or WebP</p>
          <button className="primary select" onClick={pick}>
            <Upload size={19} />
            Select files
          </button>
          <span>
            <ShieldCheck size={15} />
            Files stay on your device
          </span>
        </div>
      </section>
      {count > 0 && (
        <button className="resume" onClick={() => go('workspace')}>
          Resume workspace · {count} {count === 1 ? 'page' : 'pages'}
          <ArrowRight size={16} />
        </button>
      )}
      <section aria-label="Tool catalogue" className="catalogue">
        <div className="filters">
          <div className="tabs">
            {['All tools', 'PDF', 'Images', 'Favorites'].map((f) => (
              <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>
                {f === 'Favorites' && <Star size={16} />}
                {f}
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={19} />
            <input
              aria-label="Find a tool"
              aria-keyshortcuts="/"
              ref={input}
              placeholder="Search tools..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={16} />
              </button>
            ) : (
              <kbd title="Search shortcut while focus is in Tools">/</kbd>
            )}
          </label>
        </div>
        {favoriteWarning && <p role="status">Favorites could not be saved. Changes are temporary.</p>}
        <div className="cards">
          {visible.map(({ id, title, description, icon: Icon, color }) => {
            const saved = favorites.includes(id)
            return (
              <article className="card" key={id}>
                <button className="open-tool" onClick={() => choose(id)}>
                  <span className={'tile ' + color}>
                    <Icon size={24} />
                  </span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </button>
                <button
                  aria-label={(saved ? 'Unfavorite ' : 'Favorite ') + title}
                  aria-pressed={saved}
                  className="star"
                  onClick={() => {
                    const next = saved ? favorites.filter((s) => s !== id) : [...favorites, id]
                    fav(next)
                    try {
                      localStorage.setItem('favorites', JSON.stringify(next))
                      setFavoriteWarning(false)
                    } catch {
                      setFavoriteWarning(true)
                    }
                  }}
                >
                  <Star size={18} fill={saved ? 'currentColor' : 'none'} />
                </button>
              </article>
            )
          })}
        </div>
        {!visible.length && (
          <div className="empty">
            <h3>{query ? 'No matching tools' : 'Your favorites will appear here'}</h3>
            <p>
              {query
                ? matches.length && filter !== 'All tools'
                  ? 'Matching tools are outside this filter. Search all tools without clearing your search.'
                  : 'Try “photos”, “merge” or “email”.'
                : 'Select the star on any tool to keep it handy.'}
            </p>
            <button
              className="secondary"
              onClick={() => {
                if (!(query && matches.length && filter !== 'All tools')) setQuery('')
                setFilter('All tools')
              }}
            >
              Show all tools
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
