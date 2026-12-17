// KIDSTube CMS: manage the videos, shorts and categories the app shows.
// Served at /cms. Talks to the API under /api/admin (session cookie).
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowDown, ArrowUp, Clapperboard, ExternalLink, FolderTree, Image, LayoutDashboard, LogOut, Paintbrush, Pencil, Plus, RefreshCw, Search, Trash2, Tv, X,
} from 'lucide-react'
import { AGES, HOME_ROWS, HOME_ROW_LABELS, SOURCES, SOURCE_LABELS, type Age, type CatalogItem, type HomeRow, type Kind, type Status } from '../../shared/catalog'
import { ICON_NAMES, type IconName } from '../../shared/site'
import { ICONS } from '../icons'
import { ApiError, api } from './api'
import { MediaLibrary, SiteDesign } from './SiteDesign'
import './cms.css'

type Admin = { email: string; name: string }
type Section = 'dashboard' | 'video' | 'short' | 'categories' | 'design' | 'media'
type CategoryRow = { name: string; sortOrder: number; videos: number; icon: IconName; color: string; featured: boolean }
type Stats = {
  totals: Record<'videos' | 'shorts' | 'drafts' | 'categories', number>
  bySource: { source: CatalogItem['source']; total: number }[]
  byCategory: { name: string; total: number }[]
  activity: { actor: string; action: string; target: string | null; details: Record<string, unknown>; created_at: string }[]
}

export default function CmsApp() {
  const [admin, setAdmin] = useState<Admin | null | undefined>(undefined)
  const [section, setSectionRaw] = useState<Section>('dashboard')
  // Site design keeps unpublished edits in memory; ask before leaving it.
  const designDirty = useRef(false)
  const setDirty = useCallback((dirty: boolean) => { designDirty.current = dirty }, [])
  const setSection = useCallback((next: Section) => {
    if (designDirty.current && next !== 'design' && !window.confirm('You have unpublished design changes. Leave and lose them?')) return
    designDirty.current = false
    setSectionRaw(next)
  }, [])

  useEffect(() => {
    api<{ admin: Admin }>('/me').then((r) => setAdmin(r.admin)).catch(() => setAdmin(null))
  }, [])

  // Any 401 later (session expired) sends the admin back to sign in.
  const onAuthError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) setAdmin(null)
  }, [])

  if (admin === undefined) return <div className="cms-root cms-center"><div className="cms-spinner" /></div>
  if (!admin) return <Login onSignedIn={setAdmin} />

  const nav: [Section, string, ReactNode][] = [
    ['dashboard', 'Dashboard', <LayoutDashboard key="d" />],
    ['video', 'Videos', <Tv key="v" />],
    ['short', 'Shorts & reels', <Clapperboard key="s" />],
    ['categories', 'Categories', <FolderTree key="c" />],
    ['design', 'Site design', <Paintbrush key="p" />],
    ['media', 'Media library', <Image key="m" />],
  ]
  return (
    <div className="cms-root">
      <aside className="cms-side">
        <a className="cms-brand" href="/"><img src="/kidstube-logo.png" alt="KIDSTube" /><span>CMS</span></a>
        <nav>{nav.map(([id, label, icon]) => <button key={id} className={`${section === id ? 'active' : ''}${id === 'design' ? ' cms-nav-gap' : ''}`} onClick={() => setSection(id)}>{icon}<span>{label}</span></button>)}</nav>
        <div className="cms-side-foot">
          <div className="cms-me"><strong>{admin.name}</strong><span>{admin.email}</span></div>
          <button onClick={async () => { await api('/logout', { method: 'POST' }).catch(() => {}); setAdmin(null) }}><LogOut /> Sign out</button>
        </div>
      </aside>
      <main className="cms-main">
        {section === 'dashboard' && <Dashboard onAuthError={onAuthError} go={setSection} />}
        {(section === 'video' || section === 'short') && <ContentList key={section} kind={section} onAuthError={onAuthError} />}
        {section === 'categories' && <Categories onAuthError={onAuthError} />}
        {section === 'design' && <SiteDesign onAuthError={onAuthError} setDirty={setDirty} />}
        {section === 'media' && <MediaLibrary onAuthError={onAuthError} />}
      </main>
    </div>
  )
}

// ---------- Sign in ----------

function Login({ onSignedIn }: { onSignedIn: (admin: Admin) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSignedIn((await api<{ admin: Admin }>('/login', { method: 'POST', body: { email, password } })).admin)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="cms-root cms-center">
      <form className="cms-login" onSubmit={submit}>
        <img src="/kidstube-logo.png" alt="KIDSTube" />
        <h1>Content manager</h1>
        <p>Sign in to manage KIDSTube's videos, pages and design.</p>
        <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div className="cms-error">{error}</div>}
        <button className="cms-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <a href="/">← Back to KIDSTube</a>
      </form>
    </div>
  )
}

// ---------- Dashboard ----------

const ACTION_LABELS: Record<string, string> = {
  login: 'signed in', 'video.create': 'added', 'video.update': 'edited', 'video.delete': 'deleted',
  'category.create': 'added category', 'category.rename': 'renamed category', 'category.delete': 'deleted category', 'category.merge': 'combined categories into',
  'category.update': 'restyled category', 'category.reorder': 'reordered categories',
  'site.update': 'changed the site design', 'media.upload': 'uploaded picture', 'media.delete': 'deleted picture',
}

function Dashboard({ onAuthError, go }: { onAuthError: (e: unknown) => void; go: (s: Section) => void }) {
  const [stats, setStats] = useState<Stats | null>(null)
  useEffect(() => {
    api<Stats>('/stats').then(setStats).catch(onAuthError)
  }, [onAuthError])
  if (!stats) return <div className="cms-loading">Loading…</div>
  const t = stats.totals
  const max = Math.max(1, ...stats.byCategory.map((c) => c.total))
  return (
    <>
      <header className="cms-head"><div><p>Overview</p><h1>Dashboard</h1></div></header>
      <div className="cms-stats">
        <button onClick={() => go('video')}><span>Videos</span><strong>{t.videos}</strong></button>
        <button onClick={() => go('short')}><span>Shorts & reels</span><strong>{t.shorts}</strong></button>
        <div><span>Drafts (hidden)</span><strong>{t.drafts}</strong></div>
        <div><span>Platforms</span><strong>{stats.bySource.length}</strong></div>
        <button onClick={() => go('categories')}><span>Categories</span><strong>{t.categories}</strong></button>
      </div>
      <div className="cms-grid2">
        <section className="cms-card">
          <h2>By platform</h2>
          {stats.bySource.map((s) => (
            <div className={`cms-bar ${s.source}`} key={s.source}><span>{SOURCE_LABELS[s.source]}</span><i><b style={{ width: `${(s.total / Math.max(1, ...stats.bySource.map((x) => x.total))) * 100}%` }} /></i><em>{s.total}</em></div>
          ))}
        </section>
        <section className="cms-card">
          <h2>Biggest categories</h2>
          {stats.byCategory.map((c) => (
            <div className="cms-bar" key={c.name}><span>{c.name}</span><i><b style={{ width: `${(c.total / max) * 100}%` }} /></i><em>{c.total}</em></div>
          ))}
        </section>
        <section className="cms-card">
          <h2>Recent activity</h2>
          {stats.activity.length === 0 && <p className="cms-muted">Nothing yet.</p>}
          <ul className="cms-activity">
            {stats.activity.map((a, i) => (
              <li key={i}>
                <strong>{a.actor}</strong> {ACTION_LABELS[a.action] ?? a.action}{' '}
                {typeof a.details.title === 'string' ? `“${a.details.title}”` : Array.isArray(a.details.parts) && a.details.parts.length ? `(${(a.details.parts as string[]).join(', ')})` : a.target ?? ''}
                <time>{new Date(a.created_at).toLocaleString()}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}

// ---------- Videos / shorts ----------

function Thumb({ item }: { item: CatalogItem }) {
  const [src, setSrc] = useState(item.thumbnail)
  if (!src) return <div className={`cms-thumb cms-thumb-badge ${item.kind} ${item.source}`}>{SOURCE_LABELS[item.source]}</div>
  return (
    <img className={`cms-thumb ${item.kind}`} src={src} alt="" loading="lazy"
      onLoad={(e) => { if (e.currentTarget.naturalWidth <= 120 && src.includes('oardefault')) setSrc(src.replace('oardefault', 'hqdefault')) }}
      onError={() => setSrc(src.includes('oardefault') ? src.replace('oardefault', 'hqdefault') : '')} />
  )
}

function ContentList({ kind, onAuthError }: { kind: Kind; onAuthError: (e: unknown) => void }) {
  const [items, setItems] = useState<CatalogItem[] | null>(null)
  const [categories, setCategories] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [source, setSource] = useState('')
  const [editing, setEditing] = useState<CatalogItem | 'new' | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(() => {
    api<{ items: CatalogItem[] }>(`/videos?kind=${kind}`).then((r) => setItems(r.items)).catch(onAuthError)
    api<{ categories: CategoryRow[] }>('/categories').then((r) => setCategories(r.categories.map((c) => c.name))).catch(onAuthError)
  }, [kind, onAuthError])
  useEffect(load, [load])

  const visible = useMemo(() => (items ?? []).filter((v) =>
    (!category || v.category === category) && (!status || v.status === status) && (!source || v.source === source) &&
    (!q || `${v.title} ${v.channel} ${v.externalId}`.toLowerCase().includes(q.toLowerCase())),
  ), [items, category, status, source, q])

  const flash = (text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 3000)
  }
  const toggleStatus = async (item: CatalogItem) => {
    try {
      const next: Status = item.status === 'published' ? 'draft' : 'published'
      const updated = await api<CatalogItem>(`/videos/${item.id}`, { method: 'PATCH', body: { status: next } })
      setItems((prev) => prev?.map((v) => (v.id === item.id ? updated : v)) ?? null)
      flash(next === 'published' ? `“${item.title}” is live in the app.` : `“${item.title}” is hidden from the app.`)
    } catch (e) {
      onAuthError(e)
      flash((e as Error).message)
    }
  }
  const remove = async (item: CatalogItem) => {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) return
    try {
      await api(`/videos/${item.id}`, { method: 'DELETE' })
      setItems((prev) => prev?.filter((v) => v.id !== item.id) ?? null)
      flash('Deleted.')
    } catch (e) {
      onAuthError(e)
      flash((e as Error).message)
    }
  }

  const title = kind === 'video' ? 'Videos' : 'Shorts & reels'
  return (
    <>
      <header className="cms-head">
        <div><p>Content</p><h1>{title}</h1></div>
        <div className="cms-head-actions">
          <button className="cms-ghost" onClick={load}><RefreshCw /> Refresh</button>
          <button className="cms-primary" onClick={() => setEditing('new')}><Plus /> Add {kind === 'video' ? 'video' : 'short or reel'}</button>
        </div>
      </header>
      <div className="cms-toolbar">
        <div className="cms-search"><Search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, channel or video id" /></div>
        <select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={source} onChange={(e) => setSource(e.target.value)}><option value="">All platforms</option>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}</select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option></select>
      </div>
      {notice && <div className="cms-notice">{notice}</div>}
      {!items ? <div className="cms-loading">Loading…</div> : (
        <div className="cms-table-wrap">
          <table className="cms-table">
            <thead><tr><th>{visible.length} of {items.length}</th><th>Category</th><th>Age</th><th>Platform & link</th><th>Status</th><th /></tr></thead>
            <tbody>
              {visible.map((v) => (
                <tr key={v.id}>
                  <td><div className="cms-title-cell"><Thumb item={v} /><div><strong>{v.title}</strong><span>{v.channel}{v.via ? ` · via ${v.via}` : ''}{v.homeRows.length ? ` · Home: ${v.homeRows.map((r) => HOME_ROW_LABELS[r]).join(', ')}` : ''}</span></div></div></td>
                  <td>{v.category}</td>
                  <td>{v.age}</td>
                  <td><a className={`cms-link ${v.source}`} href={v.url} target="_blank" rel="noreferrer">{SOURCE_LABELS[v.source]} <ExternalLink /></a><code>{v.externalId}</code></td>
                  <td><button className={`cms-status ${v.status}`} onClick={() => toggleStatus(v)} title="Click to switch">{v.status === 'published' ? 'Published' : 'Draft'}</button></td>
                  <td><div className="cms-row-actions"><button onClick={() => setEditing(v)} aria-label="Edit"><Pencil /></button><button onClick={() => remove(v)} aria-label="Delete"><Trash2 /></button></div></td>
                </tr>
              ))}
              {visible.length === 0 && <tr><td colSpan={6} className="cms-empty">Nothing matches these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <Editor
          kind={kind}
          item={editing === 'new' ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onAuthError={onAuthError}
          onSaved={(saved, created) => {
            setEditing(null)
            if (saved.kind !== kind) {
              setItems((prev) => prev?.filter((v) => v.id !== saved.id) ?? null)
              flash(`Saved, and moved to ${saved.kind === 'video' ? 'Videos' : 'Shorts & reels'}.`)
            } else {
              setItems((prev) => (created ? [...(prev ?? []), saved] : prev?.map((v) => (v.id === saved.id ? saved : v)) ?? null))
              flash(created ? `Added “${saved.title}”.` : 'Saved.')
            }
          }}
        />
      )}
    </>
  )
}

type Draft = {
  url: string; kind: Kind; title: string; channel: string; duration: string; category: string; age: Age
  description: string; via: string; homeRows: HomeRow[]; status: Status
}

function Editor({ kind, item, categories, onClose, onSaved, onAuthError }: {
  kind: Kind; item: CatalogItem | null; categories: string[]
  onClose: () => void; onSaved: (item: CatalogItem, created: boolean) => void; onAuthError: (e: unknown) => void
}) {
  const [d, setD] = useState<Draft>(() => item
    ? { url: item.url, kind: item.kind, title: item.title, channel: item.channel, duration: item.duration, category: item.category, age: item.age, description: item.description, via: item.via ?? '', homeRows: item.homeRows, status: item.status }
    : { url: '', kind, title: '', channel: '', duration: '', category: categories[0] ?? '', age: '6-8', description: '', via: '', homeRows: [], status: 'published' })
  const [preview, setPreview] = useState<string | null>(item?.embedUrl ?? null)
  const [lookupNote, setLookupNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }))

  const lookup = async () => {
    setError('')
    setLookupNote('Checking the link…')
    try {
      const r = await api<{ source: CatalogItem['source']; externalId: string; kind: Kind; title?: string; channel?: string; duration?: string; embedUrl: string; existing: { id: string; title: string } | null }>('/lookup', { method: 'POST', body: { url: d.url } })
      if (r.existing && r.existing.id !== item?.id) {
        setLookupNote('')
        setError(`Already in the catalog as “${r.existing.title}”.`)
        return
      }
      setD((prev) => ({ ...prev, kind: r.kind, title: prev.title || r.title || '', channel: prev.channel || r.channel || '', duration: prev.duration || r.duration || '' }))
      setPreview(r.embedUrl)
      const label = SOURCE_LABELS[r.source]
      const filled = [r.title && 'title', r.channel && 'channel', r.duration && 'length'].filter(Boolean)
      setLookupNote(`Found on ${label}${r.kind === 'short' ? ' (vertical, saved as a short)' : ''}. ` +
        (filled.length ? `Filled in: ${filled.join(', ')}.` : `${label} does not share the title, so type one in.`))
    } catch (e) {
      onAuthError(e)
      setLookupNote('')
      setError((e as Error).message)
    }
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const payload = { ...d, via: d.via || null, homeRows: d.kind === 'video' ? d.homeRows : [] }
      const saved = item
        ? await api<CatalogItem>(`/videos/${item.id}`, { method: 'PATCH', body: payload.url === item.url ? { ...payload, url: undefined } : payload })
        : await api<CatalogItem>('/videos', { method: 'POST', body: payload })
      onSaved(saved, !item)
    } catch (err) {
      onAuthError(err)
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="cms-modal-backdrop" onClick={onClose}>
      <form className="cms-modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <header><h2>{item ? 'Edit' : 'Add'} {d.kind === 'video' ? 'video' : 'short or reel'}</h2><button type="button" onClick={onClose} aria-label="Close"><X /></button></header>
        <div className="cms-modal-body">
          <div className="cms-form">
            <label className="cms-span2">Video link (where the video lives)
              <div className="cms-url-row">
                <input value={d.url} onChange={(e) => { set('url', e.target.value); setLookupNote('') }} placeholder="Link from YouTube, Instagram, TikTok, Vimeo or Dailymotion" required />
                <button type="button" className="cms-ghost" onClick={lookup} disabled={!d.url.trim()}>Fetch details</button>
              </div>
              {lookupNote && <small className="cms-ok">{lookupNote}</small>}
            </label>
            <label className="cms-span2">Title<input value={d.title} onChange={(e) => set('title', e.target.value)} required maxLength={200} /></label>
            <label>Channel<input value={d.channel} onChange={(e) => set('channel', e.target.value)} maxLength={120} /></label>
            <label>Type
              <select value={d.kind} onChange={(e) => set('kind', e.target.value as Kind)}><option value="video">Video</option><option value="short">Short / reel</option></select>
            </label>
            <label>Category<select value={d.category} onChange={(e) => set('category', e.target.value)}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Age group<select value={d.age} onChange={(e) => set('age', e.target.value as Age)}>{AGES.map((a) => <option key={a} value={a}>{a} years</option>)}</select></label>
            <label>Duration<input value={d.duration} onChange={(e) => set('duration', e.target.value)} placeholder="e.g. 3:45" maxLength={20} /></label>
            <label>Picked from (optional)<input value={d.via} onChange={(e) => set('via', e.target.value)} placeholder="e.g. KidVideo.org" maxLength={120} /></label>
            <label className="cms-span2">Description<textarea value={d.description} onChange={(e) => set('description', e.target.value)} rows={3} maxLength={1000} /></label>
            {d.kind === 'video' && (
              <fieldset className="cms-span2"><legend>Show on the home page in</legend>
                {HOME_ROWS.map((r) => (
                  <label key={r} className="cms-check"><input type="checkbox" checked={d.homeRows.includes(r)} onChange={() => set('homeRows', d.homeRows.includes(r) ? d.homeRows.filter((x) => x !== r) : [...d.homeRows, r])} />{HOME_ROW_LABELS[r]}</label>
                ))}
              </fieldset>
            )}
            <fieldset className="cms-span2"><legend>Status</legend>
              <label className="cms-check"><input type="radio" checked={d.status === 'published'} onChange={() => set('status', 'published')} />Published: kids can watch it</label>
              <label className="cms-check"><input type="radio" checked={d.status === 'draft'} onChange={() => set('status', 'draft')} />Draft: hidden from the app</label>
            </fieldset>
          </div>
          <div className={`cms-preview ${d.kind}`}>
            {preview ? <iframe src={preview} title="Preview" allow="encrypted-media; picture-in-picture" /> : <p>Paste a link and press “Fetch details” to preview it here.</p>}
          </div>
        </div>
        {error && <div className="cms-error">{error}</div>}
        <footer><button type="button" className="cms-ghost" onClick={onClose}>Cancel</button><button className="cms-primary" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : 'Add to catalog'}</button></footer>
      </form>
    </div>
  )
}

// ---------- Categories ----------

function Categories({ onAuthError }: { onAuthError: (e: unknown) => void }) {
  const [rows, setRows] = useState<CategoryRow[] | null>(null)
  const [name, setName] = useState('')
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    api<{ categories: CategoryRow[] }>('/categories').then((r) => setRows(r.categories)).catch(onAuthError)
  }, [onAuthError])
  useEffect(load, [load])
  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
      load()
    } catch (e) {
      onAuthError(e)
      setError((e as Error).message)
      load()
    }
  }
  // Show the change at once, then save it.
  const restyle = (c: CategoryRow, value: Partial<Pick<CategoryRow, 'icon' | 'color' | 'featured'>>) => {
    setRows((prev) => prev?.map((r) => (r.name === c.name ? { ...r, ...value } : r)) ?? null)
    run(() => api(`/categories/${encodeURIComponent(c.name)}`, { method: 'PATCH', body: value }))
  }
  const reorder = (i: number, delta: number) => {
    if (!rows) return
    const next = [...rows]
    const j = i + delta
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    setRows(next)
    run(() => api('/categories/order', { method: 'POST', body: { names: next.map((r) => r.name) } }))
  }
  return (
    <>
      <header className="cms-head"><div><p>Organise</p><h1>Categories</h1></div></header>
      <form className="cms-toolbar" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/categories', { method: 'POST', body: { name } }); setName('') }) }}>
        <input className="cms-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" maxLength={60} />
        <button className="cms-primary" disabled={!name.trim()}><Plus /> Add category</button>
      </form>
      <p className="cms-muted">The order here is the order of the category buttons in the app. Categories marked “Show as tile” appear as coloured tiles on the home and Explore pages. To combine two categories, use “Combine into…”: the videos move over and the old category is removed.</p>
      {error && <div className="cms-error">{error}</div>}
      {!rows ? <div className="cms-loading">Loading…</div> : (
        <div className="cms-table-wrap">
          <table className="cms-table cms-cat-table">
            <thead><tr><th>Tile</th><th>Name</th><th>Icon</th><th>Colour</th><th>Show as tile</th><th /></tr></thead>
            <tbody>
              {rows.map((c, i) => {
                const Icon = ICONS[c.icon] ?? ICONS.Sparkles
                return (
                  <tr key={c.name}>
                    <td><span className="cms-cat-tile" style={{ background: c.color }}><Icon /></span></td>
                    <td>
                      {renaming?.from === c.name ? (
                        <form className="cms-inline-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/categories/${encodeURIComponent(c.name)}`, { method: 'PATCH', body: { name: renaming.to } }); setRenaming(null) }) }}>
                          <input className="cms-input" autoFocus value={renaming.to} onChange={(e) => setRenaming({ from: c.name, to: e.target.value })} />
                          <button className="cms-primary">Save</button><button type="button" className="cms-ghost" onClick={() => setRenaming(null)}>Cancel</button>
                        </form>
                      ) : <><strong>{c.name}</strong><span className="cms-muted"> · {c.videos} item{c.videos === 1 ? '' : 's'}</span></>}
                    </td>
                    <td>
                      <select value={c.icon} onChange={(e) => restyle(c, { icon: e.target.value as IconName })} aria-label="Icon">
                        {ICON_NAMES.map((n) => <option key={n} value={n}>{n.replace(/\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}
                      </select>
                    </td>
                    <td><input type="color" className="cms-color-input" value={c.color} onChange={(e) => setRows((prev) => prev?.map((r) => (r.name === c.name ? { ...r, color: e.target.value } : r)) ?? null)} onBlur={(e) => restyle(c, { color: e.target.value })} aria-label="Colour" /></td>
                    <td><input type="checkbox" checked={c.featured} onChange={(e) => restyle(c, { featured: e.target.checked })} aria-label="Show as tile" /></td>
                    <td>
                      <div className="cms-row-actions">
                        <button onClick={() => reorder(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp /></button>
                        <button onClick={() => reorder(i, 1)} disabled={i === rows.length - 1} aria-label="Move down"><ArrowDown /></button>
                        <button onClick={() => setRenaming({ from: c.name, to: c.name })} aria-label="Rename"><Pencil /></button>
                        <select className="cms-merge" value="" aria-label={`Combine ${c.name} into another category`} title="Combine into another category: its videos move there" onChange={(e) => {
                          const into = e.target.value
                          if (into && window.confirm(`Combine “${c.name}” into “${into}”?\n\nIts ${c.videos} video(s) move to “${into}” and “${c.name}” is removed.`))
                            run(() => api(`/categories/${encodeURIComponent(c.name)}/merge`, { method: 'POST', body: { into } }))
                        }}>
                          <option value="">Combine into…</option>
                          {rows.filter((r) => r.name !== c.name).map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
                        </select>
                        <button disabled={c.videos > 0} title={c.videos > 0 ? 'Move or delete its videos first' : 'Delete'} onClick={() => window.confirm(`Delete category “${c.name}”?`) && run(() => api(`/categories/${encodeURIComponent(c.name)}`, { method: 'DELETE' }))} aria-label="Delete"><Trash2 /></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
