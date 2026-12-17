// CMS: Site design. Edits the app's look, home page, menu, wording and features, with a live preview.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Laptop, Monitor, Plus, RotateCcw, Save, Smartphone, Tablet, Trash2, Upload, X,
} from 'lucide-react'
import { HOME_ROWS, HOME_ROW_LABELS, SOURCES, SOURCE_LABELS, type CatalogItem } from '../../shared/catalog'
import {
  FILTER_LABELS, FILTER_TYPES, FIXED_TARGETS, FONTS, ICON_NAMES, SECTION_TYPES, SECTION_TYPE_LABELS, TEXT_FIELDS, THEME_PRESETS,
  type FilterType, type HomeSection, type IconName, type NavItem, type SectionType, type SiteSettings,
} from '../../shared/site'
import { ICONS } from '../icons'
import { api, uploadImage, type MediaItem } from './api'

type Tab = 'brand' | 'home' | 'menu' | 'texts' | 'features'
type Device = 'desktop' | 'tablet' | 'mobile'
const DEVICES: Record<Device, { w: number; h: number; icon: ReactNode; label: string }> = {
  desktop: { w: 1280, h: 800, icon: <Monitor />, label: 'Computer' },
  tablet: { w: 820, h: 1100, icon: <Tablet />, label: 'Tablet' },
  mobile: { w: 390, h: 800, icon: <Smartphone />, label: 'Phone' },
}
const TABS: [Tab, string][] = [['brand', 'Brand & colours'], ['home', 'Home page'], ['menu', 'Menu'], ['texts', 'Texts'], ['features', 'Features & defaults']]

const strip = (s: SiteSettings & { updatedAt?: string | null }): SiteSettings => {
  const { updatedAt: _ignored, ...rest } = s
  return rest
}
const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`
const move = <T,>(list: T[], i: number, delta: number) => {
  const j = i + delta
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

export function SiteDesign({ onAuthError, setDirty }: { onAuthError: (e: unknown) => void; setDirty: (dirty: boolean) => void }) {
  const [saved, setSaved] = useState<SiteSettings | null>(null)
  const [defaults, setDefaults] = useState<SiteSettings | null>(null)
  const [draft, setDraft] = useState<SiteSettings | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [videos, setVideos] = useState<CatalogItem[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [tab, setTab] = useState<Tab>('brand')
  const [device, setDevice] = useState<Device>('desktop')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    api<{ site: SiteSettings & { updatedAt: string | null }; defaults: SiteSettings }>('/site').then((r) => {
      setSaved(strip(r.site))
      setDraft(strip(r.site))
      setDefaults(r.defaults)
      setUpdatedAt(r.site.updatedAt)
    }).catch(onAuthError)
    api<{ items: CatalogItem[] }>('/videos?kind=video').then((r) => setVideos(r.items)).catch(onAuthError)
    api<{ categories: { name: string }[] }>('/categories').then((r) => setCategories(r.categories.map((c) => c.name))).catch(onAuthError)
  }, [onAuthError])

  const dirty = useMemo(() => Boolean(draft && saved && JSON.stringify(draft) !== JSON.stringify(saved)), [draft, saved])
  useEffect(() => setDirty(dirty), [dirty, setDirty])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Live preview: the app in the frame shows the draft as it is typed.
  const sendPreview = useCallback(() => {
    if (draft) frame.current?.contentWindow?.postMessage({ type: 'kidstube:preview', site: draft }, window.location.origin)
  }, [draft])
  useEffect(sendPreview, [sendPreview])
  useEffect(() => {
    const ready = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && (e.data as { type?: string })?.type === 'kidstube:preview-ready') sendPreview()
    }
    window.addEventListener('message', ready)
    return () => window.removeEventListener('message', ready)
  }, [sendPreview])

  if (!draft || !saved || !defaults) return <div className="cms-loading">Loading…</div>

  const update = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d))
  const patch = <K extends keyof SiteSettings>(key: K, value: Partial<SiteSettings[K]>) => setDraft((d) => (d ? { ...d, [key]: { ...(d[key] as object), ...value } } : d))

  const save = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const r = await api<{ site: SiteSettings & { updatedAt: string } }>('/site', { method: 'PUT', body: draft })
      setSaved(strip(r.site))
      setDraft(strip(r.site))
      setUpdatedAt(r.site.updatedAt)
      setMessage({ ok: true, text: 'Published. Visitors see the changes within about 15 seconds.' })
    } catch (e) {
      onAuthError(e)
      setMessage({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }
  const restoreTab = () => {
    if (!window.confirm('Put this tab back to how KIDSTube looked at the start? You can still discard before publishing.')) return
    const parts: Record<Tab, (keyof SiteSettings)[]> = { brand: ['brand', 'theme'], home: ['home', 'hero', 'announcement', 'layout'], menu: ['nav'], texts: ['texts'], features: ['features', 'parent', 'profile'] }
    setDraft((d) => (d ? { ...d, ...Object.fromEntries(parts[tab].map((k) => [k, defaults[k]])) } : d))
  }

  const dev = DEVICES[device]
  return (
    <>
      <header className="cms-head">
        <div><p>Site design</p><h1>Look, pages & wording</h1></div>
        <div className="cms-head-actions">
          {updatedAt && !dirty && <span className="cms-muted cms-saved-at">Last published {new Date(updatedAt).toLocaleString()}</span>}
          {dirty && <span className="cms-unsaved">Unpublished changes</span>}
          <button className="cms-ghost" onClick={() => setDraft(saved)} disabled={!dirty}><X /> Discard</button>
          <button className="cms-primary" onClick={save} disabled={!dirty || busy}><Save /> {busy ? 'Publishing…' : 'Publish changes'}</button>
        </div>
      </header>
      {message && <div className={message.ok ? 'cms-notice' : 'cms-error'}>{message.text}</div>}
      <div className="cms-design">
        <div className="cms-design-edit">
          <div className="cms-tabs">
            {TABS.map(([id, label]) => <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          {tab === 'brand' && <BrandTab site={draft} patch={patch} onAuthError={onAuthError} />}
          {tab === 'home' && <HomeTab site={draft} update={update} patch={patch} videos={videos} categories={categories} onAuthError={onAuthError} />}
          {tab === 'menu' && <MenuTab nav={draft.nav} setNav={(nav) => update('nav', nav)} categories={categories} />}
          {tab === 'texts' && <TextsTab texts={draft.texts} setTexts={(texts) => update('texts', texts)} />}
          {tab === 'features' && <FeaturesTab site={draft} patch={patch} />}
          <button className="cms-link-btn" onClick={restoreTab}><RotateCcw /> Restore this tab to the original KIDSTube design</button>
        </div>
        <aside className="cms-design-preview">
          <div className="cms-preview-bar">
            <strong><Eye /> Live preview</strong>
            <div className="cms-seg">
              {(Object.keys(DEVICES) as Device[]).map((d) => <button key={d} className={device === d ? 'active' : ''} onClick={() => setDevice(d)} title={DEVICES[d].label}>{DEVICES[d].icon}</button>)}
            </div>
            <a className="cms-ghost cms-small" href="/" target="_blank" rel="noreferrer"><Laptop /> Open site</a>
          </div>
          <ScaledFrame width={dev.w} height={dev.h}>
            <iframe ref={frame} src="/?preview=1" title="Site preview" onLoad={sendPreview} />
          </ScaledFrame>
          <p className="cms-muted cms-small-note">The preview shows your changes before they are published. Click around in it to see other pages.</p>
        </aside>
      </div>
    </>
  )
}

/** Shows a device-sized page shrunk to fit the column. */
function ScaledFrame({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.4)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setScale(Math.min(1, el.clientWidth / width, (window.innerHeight - 230) / height))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [width, height])
  return (
    <div className="cms-frame-box" ref={box}>
      <div className="cms-frame" style={{ width: width * scale, height: height * scale }}>
        <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>{children}</div>
      </div>
    </div>
  )
}

// ---------- Small form parts ----------

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <label className={`cms-field${wide ? ' cms-span2' : ''}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  // What is being typed, until the box loses focus; otherwise the saved colour.
  const [typing, setTyping] = useState<string | null>(null)
  return (
    <label className="cms-field cms-color">
      <span>{label}</span>
      <div>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <input value={typing ?? value} maxLength={7} onBlur={() => setTyping(null)} onChange={(e) => { setTyping(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value.toLowerCase()) }} />
      </div>
    </label>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="cms-toggle-row">
      <div><strong>{label}</strong>{hint && <small>{hint}</small>}</div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><i />
    </label>
  )
}

function IconSelect({ value, onChange }: { value: IconName; onChange: (v: IconName) => void }) {
  const Icon = ICONS[value]
  return (
    <div className="cms-icon-select">
      <Icon />
      <select value={value} onChange={(e) => onChange(e.target.value as IconName)} aria-label="Icon">
        {ICON_NAMES.map((n) => <option key={n} value={n}>{n.replace(/\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}
      </select>
    </div>
  )
}

export function ImageField({ label, hint, value, onChange, onAuthError, tall }: { label: string; hint?: string; value: string; onChange: (url: string) => void; onAuthError: (e: unknown) => void; tall?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [picking, setPicking] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const upload = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      onChange((await uploadImage(file)).url)
    } catch (e) {
      onAuthError(e)
      setError((e as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <div className="cms-field cms-span2">
      <span>{label}</span>
      <div className="cms-image-field">
        <div className={`cms-image-preview${tall ? ' tall' : ''}`}>{value ? <img src={value} alt="" /> : <ImagePlus />}</div>
        <div className="cms-image-actions">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/x-icon" hidden onChange={(e) => upload(e.target.files?.[0])} />
          <button type="button" className="cms-ghost cms-small" onClick={() => input.current?.click()} disabled={busy}><Upload /> {busy ? 'Uploading…' : 'Upload'}</button>
          <button type="button" className="cms-ghost cms-small" onClick={() => setPicking(true)}>Choose from library</button>
          {value && <button type="button" className="cms-ghost cms-small" onClick={() => onChange('')}><X /> Remove</button>}
          <input className="cms-input" value={value} onChange={(e) => onChange(e.target.value)} placeholder="…or paste an https:// image link" />
        </div>
      </div>
      {hint && <small>{hint}</small>}
      {error && <div className="cms-error">{error}</div>}
      {picking && <MediaPicker onClose={() => setPicking(false)} onPick={(url) => { onChange(url); setPicking(false) }} onAuthError={onAuthError} />}
    </div>
  )
}

// ---------- Tabs ----------

type Patch = <K extends keyof SiteSettings>(key: K, value: Partial<SiteSettings[K]>) => void
type Update = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void

function BrandTab({ site, patch, onAuthError }: { site: SiteSettings; patch: Patch; onAuthError: (e: unknown) => void }) {
  const t = site.theme
  return (
    <div className="cms-card cms-stack">
      <h2>Name and logo</h2>
      <div className="cms-form">
        <Field label="Site name" hint="Used as the logo's alternative text."><input value={site.brand.name} maxLength={60} onChange={(e) => patch('brand', { name: e.target.value })} /></Field>
        <Field label="Browser tab title"><input value={site.brand.pageTitle} maxLength={120} onChange={(e) => patch('brand', { pageTitle: e.target.value })} /></Field>
        <ImageField label="Logo" hint="Wide images work best (about 4:1, e.g. 880 × 220). Leave empty for the KIDSTube logo." value={site.brand.logoUrl} onChange={(url) => patch('brand', { logoUrl: url })} onAuthError={onAuthError} />
        <ImageField label="Tab icon (favicon)" hint="A small square image, e.g. 64 × 64 PNG." value={site.brand.faviconUrl} onChange={(url) => patch('brand', { faviconUrl: url })} onAuthError={onAuthError} />
      </div>
      <h2>Colours</h2>
      <div className="cms-presets">
        {THEME_PRESETS.map((p) => (
          <button key={p.name} type="button" onClick={() => { patch('theme', p.theme); patch('hero', p.hero) }}>
            <span className="cms-swatches">{[p.theme.primary, p.theme.secondary, p.theme.accent, p.theme.background].map((c) => <i key={c} style={{ background: c }} />)}</span>
            {p.name}
          </button>
        ))}
      </div>
      <div className="cms-form cms-colors">
        <ColorField label="Main colour (buttons, links)" value={t.primary} onChange={(v) => patch('theme', { primary: v })} />
        <ColorField label="Second colour" value={t.secondary} onChange={(v) => patch('theme', { secondary: v })} />
        <ColorField label="Highlight colour" value={t.accent} onChange={(v) => patch('theme', { accent: v })} />
        <ColorField label="Text" value={t.text} onChange={(v) => patch('theme', { text: v })} />
        <ColorField label="Page background" value={t.background} onChange={(v) => patch('theme', { background: v })} />
        <ColorField label="Bars and cards" value={t.surface} onChange={(v) => patch('theme', { surface: v })} />
      </div>
      <h2>Letters and shapes</h2>
      <div className="cms-form">
        <Field label="Font">
          <select value={t.font} onChange={(e) => patch('theme', { font: e.target.value })}>{Object.keys(FONTS).map((f) => <option key={f}>{f}</option>)}</select>
        </Field>
        <Field label={`Corner roundness: ${t.roundness === 0 ? 'square' : t.roundness < 1 ? 'slightly round' : t.roundness === 1 ? 'normal' : 'extra round'}`}>
          <input type="range" min={0} max={1.6} step={0.1} value={t.roundness} onChange={(e) => patch('theme', { roundness: Number(e.target.value) })} />
        </Field>
      </div>
      <details className="cms-advanced">
        <summary>Advanced: custom CSS</summary>
        <p className="cms-muted">Extra CSS added to every page of the app, for changes the options above do not cover. Example: <code>.featured-copy h1 {'{'} font-size: 40px {'}'}</code></p>
        <textarea className="cms-code" rows={8} value={t.customCss} maxLength={20000} spellCheck={false} onChange={(e) => patch('theme', { customCss: e.target.value })} placeholder="/* your CSS */" />
      </details>
    </div>
  )
}

function HomeTab({ site, update, patch, videos, categories, onAuthError }: { site: SiteSettings; update: Update; patch: Patch; videos: CatalogItem[]; categories: string[]; onAuthError: (e: unknown) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState<SectionType>('videos')
  const sections = site.home
  const setSections = (home: HomeSection[]) => update('home', home)
  const change = (id: string, value: Partial<HomeSection>) => setSections(sections.map((s) => (s.id === id ? { ...s, ...value } : s)))
  const single = (type: SectionType) => type === 'hero' || type === 'announcement'
  const add = () => {
    const id = newId(adding)
    const titles: Record<SectionType, string> = { hero: 'Featured banner', announcement: 'Announcement', shorts: 'Shorts', continue: 'Continue watching', videos: 'New row', categories: 'Explore categories' }
    setSections([...sections, { id, type: adding, title: titles[adding], eyebrow: adding === 'videos' ? 'Made for curious minds' : '', visible: true, filter: { by: adding === 'videos' ? 'category' : 'all', value: adding === 'videos' ? categories[0] ?? '' : '' }, limit: adding === 'categories' ? 6 : 12 }])
    setOpen(id)
  }
  return (
    <div className="cms-card cms-stack">
      <h2>Home page sections</h2>
      <p className="cms-muted">Sections show from top to bottom in this order. Use the arrows to move them, the eye to hide one, and click a section to edit it.</p>
      <div className="cms-form">
        <Field label="Add a row of shorts after every … rows of videos" hint="Each extra row shows different shorts. 0 = never.">
          <input type="number" min={0} max={20} value={site.layout.shortsEvery} onChange={(e) => update('layout', { shortsEvery: Math.min(20, Math.max(0, Number(e.target.value) || 0)) })} />
        </Field>
      </div>
      <div className="cms-sections">
        {sections.map((s, i) => (
          <div key={s.id} className={`cms-section${s.visible ? '' : ' hidden'}${open === s.id ? ' open' : ''}`}>
            <div className="cms-section-head">
              <button className="cms-section-title" onClick={() => setOpen(open === s.id ? null : s.id)}>
                <span className={`cms-type ${s.type}`}>{SECTION_TYPE_LABELS[s.type]}</span>
                <strong>{s.type === 'hero' ? site.hero.title.split('\n').join(' ') : s.type === 'announcement' ? site.announcement.text || '(no message: hidden)' : s.title}</strong>
              </button>
              <div className="cms-row-actions">
                <button onClick={() => setSections(move(sections, i, -1))} disabled={i === 0} aria-label="Move up"><ArrowUp /></button>
                <button onClick={() => setSections(move(sections, i, 1))} disabled={i === sections.length - 1} aria-label="Move down"><ArrowDown /></button>
                <button onClick={() => change(s.id, { visible: !s.visible })} aria-label={s.visible ? 'Hide' : 'Show'} title={s.visible ? 'Hide' : 'Show'}>{s.visible ? <Eye /> : <EyeOff />}</button>
                <button onClick={() => window.confirm(`Remove the “${s.title || SECTION_TYPE_LABELS[s.type]}” section?`) && setSections(sections.filter((x) => x.id !== s.id))} aria-label="Remove"><Trash2 /></button>
              </div>
            </div>
            {open === s.id && (
              <div className="cms-section-body">
                {s.type === 'announcement' && (
                  <div className="cms-form">
                    <Field label="Message (leave empty to hide the bar)" wide><input value={site.announcement.text} maxLength={240} onChange={(e) => patch('announcement', { text: e.target.value })} placeholder="e.g. New dinosaur videos this week!" /></Field>
                    <Field label="Link (optional)" wide><input value={site.announcement.link} onChange={(e) => patch('announcement', { link: e.target.value })} placeholder="https://…" /></Field>
                    <ColorField label="Bar colour" value={site.announcement.color} onChange={(v) => patch('announcement', { color: v })} />
                    <ColorField label="Text colour" value={site.announcement.textColor} onChange={(v) => patch('announcement', { textColor: v })} />
                  </div>
                )}
                {s.type === 'hero' && (
                  <div className="cms-form">
                    <Field label="Small label"><input value={site.hero.badge} maxLength={60} onChange={(e) => patch('hero', { badge: e.target.value })} /></Field>
                    <Field label="Button text"><input value={site.hero.buttonText} maxLength={40} onChange={(e) => patch('hero', { buttonText: e.target.value })} /></Field>
                    <Field label="Title (press Enter for a new line)" wide><textarea rows={2} value={site.hero.title} maxLength={120} onChange={(e) => patch('hero', { title: e.target.value })} /></Field>
                    <Field label="Subtitle" wide><input value={site.hero.subtitle} maxLength={240} onChange={(e) => patch('hero', { subtitle: e.target.value })} /></Field>
                    <Field label="Video the button plays" wide>
                      <select value={site.hero.videoId} onChange={(e) => patch('hero', { videoId: e.target.value })}>
                        <option value="">First Space video</option>
                        {videos.map((v) => <option key={v.id} value={v.id}>{v.title}{v.status === 'draft' ? ' (draft)' : ''}</option>)}
                      </select>
                    </Field>
                    <ColorField label="Background from" value={site.hero.colorFrom} onChange={(v) => patch('hero', { colorFrom: v })} />
                    <ColorField label="Background to" value={site.hero.colorTo} onChange={(v) => patch('hero', { colorTo: v })} />
                    <ColorField label="Text colour" value={site.hero.textColor} onChange={(v) => patch('hero', { textColor: v })} />
                    <ImageField label="Picture (replaces the planet drawing)" hint="Shown on the left half of the banner. Landscape pictures work best." value={site.hero.imageUrl} onChange={(url) => patch('hero', { imageUrl: url })} onAuthError={onAuthError} />
                  </div>
                )}
                {!single(s.type) && (
                  <div className="cms-form">
                    <Field label="Title"><input value={s.title} maxLength={120} onChange={(e) => change(s.id, { title: e.target.value })} /></Field>
                    <Field label="Small heading above it"><input value={s.eyebrow} maxLength={80} onChange={(e) => change(s.id, { eyebrow: e.target.value })} /></Field>
                    {s.type === 'videos' && (
                      <>
                        <Field label="Which videos">
                          <select value={s.filter.by} onChange={(e) => {
                            const by = e.target.value as FilterType
                            const value = by === 'homeRow' ? 'popular' : by === 'category' ? categories[0] ?? '' : by === 'source' ? 'youtube' : by === 'via' ? 'KidVideo.org' : ''
                            change(s.id, { filter: { by, value } })
                          }}>{FILTER_TYPES.map((f) => <option key={f} value={f}>{FILTER_LABELS[f]}</option>)}</select>
                        </Field>
                        {s.filter.by === 'homeRow' && <Field label="Home row tag" hint="Tag videos for this row in Videos → Edit."><select value={s.filter.value} onChange={(e) => change(s.id, { filter: { ...s.filter, value: e.target.value } })}>{HOME_ROWS.map((r) => <option key={r} value={r}>{HOME_ROW_LABELS[r]}</option>)}</select></Field>}
                        {s.filter.by === 'category' && <Field label="Category"><select value={s.filter.value} onChange={(e) => change(s.id, { filter: { ...s.filter, value: e.target.value } })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>}
                        {s.filter.by === 'source' && <Field label="Platform"><select value={s.filter.value} onChange={(e) => change(s.id, { filter: { ...s.filter, value: e.target.value } })}>{SOURCES.map((x) => <option key={x} value={x}>{SOURCE_LABELS[x]}</option>)}</select></Field>}
                        {s.filter.by === 'via' && <Field label="Picked from" hint='Matches the "Picked from" field of videos.'><input value={s.filter.value} maxLength={80} onChange={(e) => change(s.id, { filter: { ...s.filter, value: e.target.value } })} /></Field>}
                      </>
                    )}
                    <Field label={s.type === 'categories' ? 'How many tiles' : 'Most items to show'} hint={s.type === 'categories' ? 'Pick which categories appear in Categories → "Show as tile".' : undefined}>
                      <input type="number" min={1} max={48} value={s.limit} onChange={(e) => change(s.id, { limit: Math.min(48, Math.max(1, Number(e.target.value) || 1)) })} />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="cms-add-row">
        <select value={adding} onChange={(e) => setAdding(e.target.value as SectionType)}>
          {SECTION_TYPES.filter((t) => !single(t) || !sections.some((s) => s.type === t)).map((t) => <option key={t} value={t}>{SECTION_TYPE_LABELS[t]}</option>)}
        </select>
        <button className="cms-ghost" onClick={add} disabled={single(adding) && sections.some((s) => s.type === adding)}><Plus /> Add section</button>
      </div>
    </div>
  )
}

function MenuTab({ nav, setNav, categories }: { nav: NavItem[]; setNav: (nav: NavItem[]) => void; categories: string[] }) {
  const change = (id: string, value: Partial<NavItem>) => setNav(nav.map((n) => (n.id === id ? { ...n, ...value } : n)))
  const targets = [...FIXED_TARGETS, ...categories.map((c) => ({ value: `category:${c}`, label: `Category: ${c}` }))]
  return (
    <div className="cms-card cms-stack">
      <h2>Side menu</h2>
      <p className="cms-muted">The menu on the left (on phones, behind the ☰ button). Each item opens a page or a category.</p>
      <div className="cms-menu-list">
        {nav.map((n, i) => (
          <div key={n.id} className={`cms-menu-item${n.visible ? '' : ' hidden'}`}>
            <IconSelect value={n.icon} onChange={(icon) => change(n.id, { icon })} />
            <input className="cms-input" value={n.label} maxLength={40} onChange={(e) => change(n.id, { label: e.target.value })} aria-label="Label" />
            <select value={n.target} onChange={(e) => change(n.id, { target: e.target.value as NavItem['target'] })} aria-label="Opens">
              {targets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              {!targets.some((t) => t.value === n.target) && <option value={n.target}>{n.target.replace('category:', 'Category: ')} (missing)</option>}
            </select>
            <div className="cms-row-actions">
              <button onClick={() => setNav(move(nav, i, -1))} disabled={i === 0} aria-label="Move up"><ArrowUp /></button>
              <button onClick={() => setNav(move(nav, i, 1))} disabled={i === nav.length - 1} aria-label="Move down"><ArrowDown /></button>
              <button onClick={() => change(n.id, { visible: !n.visible })} aria-label={n.visible ? 'Hide' : 'Show'}>{n.visible ? <Eye /> : <EyeOff />}</button>
              <button onClick={() => setNav(nav.filter((x) => x.id !== n.id))} aria-label="Remove"><Trash2 /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="cms-add-row">
        <button className="cms-ghost" onClick={() => setNav([...nav, { id: newId('item'), label: categories[0] ?? 'New item', icon: 'Sparkles', target: categories[0] ? `category:${categories[0]}` : 'home', visible: true }])}><Plus /> Add menu item</button>
      </div>
    </div>
  )
}

function TextsTab({ texts, setTexts }: { texts: SiteSettings['texts']; setTexts: (t: SiteSettings['texts']) => void }) {
  const groups = [...new Set(TEXT_FIELDS.map((f) => f.group))]
  return (
    <div className="cms-stack">
      {groups.map((g) => (
        <div className="cms-card" key={g}>
          <h2>{g}</h2>
          <div className="cms-form">
            {TEXT_FIELDS.filter((f) => f.group === g).map((f) => (
              <label key={f.key} className="cms-field">
                <span>{f.label}{texts[f.key] !== f.value && <button type="button" className="cms-reset" title={`Back to: ${f.value}`} onClick={() => setTexts({ ...texts, [f.key]: f.value })}><RotateCcw /></button>}</span>
                <input value={texts[f.key]} maxLength={300} onChange={(e) => setTexts({ ...texts, [f.key]: e.target.value })} placeholder={f.value} />
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function FeaturesTab({ site, patch }: { site: SiteSettings; patch: Patch }) {
  const f = site.features
  const p = site.parent
  return (
    <div className="cms-stack">
      <div className="cms-card">
        <h2>Parts of the app</h2>
        <p className="cms-muted">Switch a part off to hide it for everyone.</p>
        <Toggle label="Shorts" hint="The Shorts feed, its menu item and the home shelf." checked={f.shorts} onChange={(v) => patch('features', { shorts: v })} />
        <Toggle label="Explore page" checked={f.explore} onChange={(v) => patch('features', { explore: v })} />
        <Toggle label="Favorites" hint="The heart button's page and menu item." checked={f.favorites} onChange={(v) => patch('features', { favorites: v })} />
        <Toggle label="Watch history" checked={f.history} onChange={(v) => patch('features', { history: v })} />
        <Toggle label="Search box" checked={f.search} onChange={(v) => patch('features', { search: v })} />
        <Toggle label="Age filter buttons" hint="The All ages / 3–5 / 6–8 / 9–12 row." checked={f.ageFilter} onChange={(v) => patch('features', { ageFilter: v })} />
        <Toggle label="Parent Zone" hint="Turning it off also hides screen-time and blocking controls from parents." checked={f.parentZone} onChange={(v) => patch('features', { parentZone: v })} />
      </div>
      <div className="cms-card">
        <h2>Parent Zone starting values</h2>
        <p className="cms-muted">Used on every device until a parent changes the setting in Parent Zone.</p>
        <div className="cms-form">
          <Field label="Daily screen time">
            <select value={p.dailyMinutes} onChange={(e) => patch('parent', { dailyMinutes: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => (i + 1) * 15).map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </Field>
          <Field label="Age group">
            <select value={p.ageRestriction} onChange={(e) => patch('parent', { ageRestriction: e.target.value as SiteSettings['parent']['ageRestriction'] })}>
              <option value="All">All ages</option><option value="3-5">3–5 years</option><option value="6-8">6–8 years</option><option value="9-12">9–12 years</option>
            </select>
          </Field>
        </div>
        <Toggle label="Children may search" checked={p.searchAllowed} onChange={(v) => patch('parent', { searchAllowed: v })} />
        <Toggle label="Start in Safe Kids Mode" checked={p.kidsLock} onChange={(v) => patch('parent', { kidsLock: v })} />
      </div>
      <div className="cms-card">
        <h2>Child profile</h2>
        <div className="cms-form">
          <Field label="Name shown on the profile card"><input value={site.profile.name} maxLength={40} onChange={(e) => patch('profile', { name: e.target.value })} /></Field>
          <Field label="Line under the name"><input value={site.profile.subtitle} maxLength={60} onChange={(e) => patch('profile', { subtitle: e.target.value })} /></Field>
        </div>
      </div>
    </div>
  )
}

// ---------- Media library ----------

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`)

function useMedia(onAuthError: (e: unknown) => void) {
  const [media, setMedia] = useState<MediaItem[] | null>(null)
  const load = useCallback(() => {
    api<{ media: MediaItem[] }>('/media').then((r) => setMedia(r.media)).catch(onAuthError)
  }, [onAuthError])
  useEffect(load, [load])
  return { media, setMedia, load }
}

function UploadButton({ onUploaded, onAuthError, onError }: { onUploaded: (m: MediaItem) => void; onAuthError: (e: unknown) => void; onError: (msg: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/x-icon" multiple hidden onChange={async (e) => {
        setBusy(true)
        onError('')
        for (const file of Array.from(e.target.files ?? [])) {
          try {
            onUploaded(await uploadImage(file))
          } catch (err) {
            onAuthError(err)
            onError(`${file.name}: ${(err as Error).message}`)
          }
        }
        setBusy(false)
        e.target.value = ''
      }} />
      <button className="cms-primary" onClick={() => input.current?.click()} disabled={busy}><Upload /> {busy ? 'Uploading…' : 'Upload images'}</button>
    </>
  )
}

export function MediaLibrary({ onAuthError }: { onAuthError: (e: unknown) => void }) {
  const { media, setMedia } = useMedia(onAuthError)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const remove = async (m: MediaItem) => {
    if (!window.confirm(`Delete “${m.name}”? Anywhere it is used will show no picture.`)) return
    try {
      await api(`/media/${m.id}`, { method: 'DELETE' })
      setMedia((prev) => prev?.filter((x) => x.id !== m.id) ?? null)
    } catch (e) {
      onAuthError(e)
      setError((e as Error).message)
    }
  }
  return (
    <>
      <header className="cms-head">
        <div><p>Site design</p><h1>Media library</h1></div>
        <div className="cms-head-actions"><UploadButton onUploaded={(m) => setMedia((prev) => [m as MediaItem, ...(prev ?? [])])} onAuthError={onAuthError} onError={setError} /></div>
      </header>
      <p className="cms-muted">Pictures for the logo, the featured banner and the tab icon. PNG, JPG, GIF, WebP or ICO, up to 2 MB each. They are stored in the database.</p>
      {error && <div className="cms-error">{error}</div>}
      {!media ? <div className="cms-loading">Loading…</div> : media.length === 0 ? <div className="cms-card cms-empty">No pictures yet. Upload one to use it on the site.</div> : (
        <div className="cms-media-grid">
          {media.map((m) => (
            <figure key={m.id} className="cms-media">
              <div><img src={m.url} alt="" loading="lazy" /></div>
              <figcaption>
                <strong title={m.name}>{m.name}</strong>
                <span>{kb(m.size)} · {new Date(m.createdAt).toLocaleDateString()}</span>
                <div className="cms-row-actions">
                  <button className="cms-ghost cms-small" onClick={() => { navigator.clipboard?.writeText(new URL(m.url, window.location.origin).href); setCopied(m.id) }}>{copied === m.id ? 'Copied' : 'Copy link'}</button>
                  <button onClick={() => remove(m)} aria-label="Delete"><Trash2 /></button>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </>
  )
}

function MediaPicker({ onClose, onPick, onAuthError }: { onClose: () => void; onPick: (url: string) => void; onAuthError: (e: unknown) => void }) {
  const { media, setMedia } = useMedia(onAuthError)
  const [error, setError] = useState('')
  return (
    <div className="cms-modal-backdrop" onClick={onClose}>
      <div className="cms-modal cms-picker" onClick={(e) => e.stopPropagation()}>
        <header><h2>Choose a picture</h2><button type="button" onClick={onClose} aria-label="Close"><X /></button></header>
        <div className="cms-modal-body cms-picker-body">
          {error && <div className="cms-error">{error}</div>}
          {!media ? <div className="cms-loading">Loading…</div> : media.length === 0 ? <p className="cms-muted">No pictures yet. Upload one below.</p> : (
            <div className="cms-media-grid">
              {media.map((m) => <button type="button" key={m.id} className="cms-media pick" onClick={() => onPick(m.url)}><div><img src={m.url} alt="" /></div><figcaption><strong>{m.name}</strong></figcaption></button>)}
            </div>
          )}
        </div>
        <footer><UploadButton onUploaded={(m) => setMedia((prev) => [m, ...(prev ?? [])])} onAuthError={onAuthError} onError={setError} /></footer>
      </div>
    </div>
  )
}
