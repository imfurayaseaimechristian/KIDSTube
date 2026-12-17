// CMS API. Every route except /login needs a signed-in admin (HttpOnly session cookie).
import { AGES, HOME_ROWS, SOURCE_LABELS, embedUrl, parseVideoLink, thumbnailUrl, watchUrl, type Kind, type ParsedLink } from '../../shared/catalog.js'
import { ICON_NAMES, type IconName } from '../../shared/site.js'
import type { Db } from '../db.js'
import { loadCategoryInfo } from '../site.js'
import { audit, body, clearSessionCookie, clientKey, fail, int, requireAdmin, router, sessionToken, setSessionCookie, str, toItem } from '../http.js'
import { clearFailures, createAdminSession, deleteAdminSession, lockedFor, newId, recordFailure, verifySecret } from '../security.js'

export const admin = router()

// ---------- Sign in ----------

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$' + 'A'.repeat(86)

admin.post('/login', async (c) => {
  const db = c.get('db')
  const input = await body(c)
  const email = str(input.email, 200).toLowerCase()
  const password = typeof input.password === 'string' ? input.password.slice(0, 200) : ''
  if (!email || !password) fail(400, 'Enter your email and password.')
  const key = `cms-login:${clientKey(c)}:${email}`
  const locked = await lockedFor(db, key)
  if (locked) fail(429, `Too many attempts. Try again in ${Math.ceil(locked / 60)} minutes.`)
  const [row] = await db.query<{ id: string; name: string; password_hash: string }>('select id, name, password_hash from admins where email = $1', [email])
  const ok = await verifySecret(password, row?.password_hash ?? DUMMY_HASH)
  if (!row || !ok) {
    await recordFailure(db, key)
    fail(401, 'Email or password is incorrect.')
  }
  await clearFailures(db, key)
  const { token, maxAge } = await createAdminSession(db, row.id)
  setSessionCookie(c, token, maxAge)
  await audit(db, email, 'login', null)
  return c.json({ admin: { email, name: row.name } })
})

admin.post('/logout', async (c) => {
  await deleteAdminSession(c.get('db'), sessionToken(c))
  clearSessionCookie(c)
  return c.json({ ok: true })
})

admin.get('/me', async (c) => c.json({ admin: await requireAdmin(c) }))

// ---------- Dashboard ----------

admin.get('/stats', async (c) => {
  await requireAdmin(c)
  const db = c.get('db')
  const [totals] = await db.query<Record<string, number>>(
    `select count(*) filter (where kind='video')::int as videos,
            count(*) filter (where kind='short')::int as shorts,
            count(*) filter (where status='draft')::int as drafts,
            (select count(*)::int from categories) as categories
     from videos`,
  )
  const bySource = await db.query(`select source, count(*)::int as total from videos group by source order by total desc`)
  const byCategory = await db.query(
    `select c.name, count(v.id)::int as total from categories c left join videos v on v.category = c.name
     group by c.name, c.sort_order order by total desc, c.sort_order limit 8`,
  )
  const activity = await db.query(`select actor, action, target, details, created_at from audit_log order by id desc limit 12`)
  return c.json({ totals, bySource, byCategory, activity })
})

// ---------- Content ----------

admin.get('/videos', async (c) => {
  await requireAdmin(c)
  const where: string[] = []
  const params: unknown[] = []
  for (const field of ['kind', 'status', 'source', 'category'] as const) {
    const value = c.req.query(field)
    if (value) {
      params.push(value)
      where.push(`${field} = $${params.length}`)
    }
  }
  const q = str(c.req.query('q'), 100)
  if (q) {
    params.push(`%${q}%`)
    where.push(`(title ilike $${params.length} or channel ilike $${params.length} or external_id ilike $${params.length})`)
  }
  const rows = await c.get('db').query(
    `select * from videos ${where.length ? 'where ' + where.join(' and ') : ''} order by kind, sort_order, created_at`,
    params,
  )
  return c.json({ items: rows.map(toItem) })
})

const LINK_HELP = 'Paste a link from YouTube, Instagram, TikTok, Vimeo or Dailymotion.'

/** Parses a pasted link; TikTok short links (vm.tiktok.com/…) are followed to the full address. */
async function resolveLink(raw: string): Promise<ParsedLink | null> {
  const parsed = parseVideoLink(raw)
  if (parsed) return parsed
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
    if (!['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname)) return null
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
    const location = res.headers.get('location')
    return location ? parseVideoLink(location) : null
  } catch {
    return null
  }
}

type Meta = { title?: string; channel?: string; thumbnail?: string; duration?: string; vertical?: boolean }

async function getJson(url: string): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } })
    return res.ok ? ((await res.json()) as Record<string, any>) : null
  } catch {
    return null
  }
}

const formatSeconds = (total: unknown) => {
  const n = Number(total)
  if (!Number.isFinite(n) || n <= 0) return undefined
  const h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), sec = Math.round(n % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}

/**
 * Asks the platform about the video. Returns null when the platform says it does not exist
 * or cannot be embedded. Instagram shares nothing without an API token, so it returns {}.
 */
async function fetchMeta(link: ParsedLink): Promise<Meta | null> {
  const q = encodeURIComponent(link.url)
  switch (link.source) {
    case 'youtube': {
      const d = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${link.externalId}`)}`)
      return d && { title: d.title, channel: d.author_name, vertical: Number(d.height) > Number(d.width) }
    }
    case 'vimeo': {
      const d = await getJson(`https://vimeo.com/api/oembed.json?url=${q}`)
      return d && { title: d.title, channel: d.author_name, duration: formatSeconds(d.duration), vertical: Number(d.height) > Number(d.width),
        thumbnail: typeof d.thumbnail_url === 'string' ? d.thumbnail_url.replace(/-d_\d+x\d+/, '-d_640x360').replace(/\?.*$/, '') : undefined }
    }
    case 'dailymotion': {
      const d = await getJson(`https://api.dailymotion.com/video/${link.externalId}?fields=title,owner.screenname,duration,aspect_ratio,allow_embed,private`)
      if (!d || d.allow_embed === false || d.private) return null
      return { title: d.title, channel: d['owner.screenname'], duration: formatSeconds(d.duration), vertical: Number(d.aspect_ratio) > 0 && Number(d.aspect_ratio) < 1 }
    }
    case 'tiktok': {
      const d = await getJson(`https://www.tiktok.com/oembed?url=${q}`)
      // TikTok often leaves out the title, and its thumbnail links expire, so none is stored.
      return d && d.embed_product_id ? { title: d.title || undefined, channel: d.author_name || undefined, vertical: true } : null
    }
    default:
      return {}
  }
}

/** Reads a pasted link and fetches what the platform shares about it (title, channel, shape…). */
admin.post('/lookup', async (c) => {
  await requireAdmin(c)
  const parsed = await resolveLink(str((await body(c)).url, 500))
  if (!parsed) fail(400, LINK_HELP)
  const [existing] = await c.get('db').query('select id, title from videos where source = $1 and external_id = $2', [parsed.source, parsed.externalId])
  const meta = await fetchMeta(parsed)
  if (!meta) fail(400, `${SOURCE_LABELS[parsed.source]} says this video does not exist or cannot be shown on other sites.`)
  const kind: Kind = parsed.isShort || meta.vertical ? 'short' : 'video'
  return c.json({
    ...parsed,
    kind,
    title: meta.title,
    channel: meta.channel,
    duration: meta.duration,
    thumbnail: meta.thumbnail ?? thumbnailUrl(parsed.source, parsed.externalId, kind),
    embedUrl: embedUrl(parsed.source, parsed.externalId),
    existing: existing ?? null,
  })
})

/** Thumbnail to store for platforms without a fixed thumbnail address (Vimeo). */
async function storedThumbnail(link: ParsedLink) {
  return link.source === 'vimeo' ? ((await fetchMeta(link))?.thumbnail ?? null) : null
}

type VideoInput = {
  kind: Kind; title: string; channel: string; duration: string; category: string; age: string
  description: string; via: string | null; homeRows: string[]; status: string; sortOrder: number
}

async function readVideoInput(db: Db, input: Record<string, unknown>, partial: boolean): Promise<Partial<VideoInput>> {
  const out: Partial<VideoInput> = {}
  const has = (k: string) => !partial || k in input
  if (has('kind')) {
    if (input.kind !== 'video' && input.kind !== 'short') fail(400, 'Type must be video or short.')
    out.kind = input.kind
  }
  if (has('title')) {
    out.title = str(input.title, 200)
    if (!out.title) fail(400, 'Give the video a title.')
  }
  if (has('channel')) out.channel = str(input.channel, 120)
  if (has('duration')) out.duration = str(input.duration, 20)
  if (has('description')) out.description = str(input.description, 1000)
  if (has('via')) out.via = str(input.via, 120) || null
  if (has('category')) {
    out.category = str(input.category, 80)
    const [found] = await db.query('select 1 from categories where name = $1', [out.category])
    if (!found) fail(400, 'Choose an existing category.')
  }
  if (has('age')) {
    if (!AGES.includes(input.age as never)) fail(400, 'Age must be 3-5, 6-8 or 9-12.')
    out.age = input.age as string
  }
  if (has('homeRows')) {
    const rows = Array.isArray(input.homeRows) ? input.homeRows : []
    if (rows.some((r) => !HOME_ROWS.includes(r as never))) fail(400, 'Unknown home row.')
    out.homeRows = [...new Set(rows as string[])]
  }
  if (has('status')) {
    if (input.status !== 'published' && input.status !== 'draft') fail(400, 'Status must be published or draft.')
    out.status = input.status
  }
  if (has('sortOrder')) out.sortOrder = int(input.sortOrder, 0, 1_000_000, 0)
  return out
}

admin.post('/videos', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const input = await body(c)
  const parsed = await resolveLink(str(input.url, 500))
  if (!parsed) fail(400, LINK_HELP)
  const v = (await readVideoInput(db, { kind: parsed.isShort ? 'short' : 'video', channel: '', duration: '', description: '', via: '', homeRows: [], status: 'published', ...input }, false)) as VideoInput
  if (!('sortOrder' in input)) {
    const [{ next }] = await db.query<{ next: number }>('select coalesce(max(sort_order), -1)::int + 1 as next from videos where kind = $1', [v.kind])
    v.sortOrder = next
  }
  const [dup] = await db.query('select id from videos where source = $1 and external_id = $2', [parsed.source, parsed.externalId])
  if (dup) fail(409, 'That video is already in the catalog.', { id: dup.id })
  const id = newId(v.kind === 'short' ? 'sht' : 'vid')
  const [row] = await db.query(
    `insert into videos (id, kind, source, external_id, url, title, channel, duration, category, age, description, via, home_rows, status, sort_order, thumbnail_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning *`,
    [id, v.kind, parsed.source, parsed.externalId, watchUrl(parsed.source, parsed.externalId, v.kind, parsed.url), v.title, v.channel, v.duration, v.category, v.age, v.description, v.via, v.homeRows, v.status, v.sortOrder, await storedThumbnail(parsed)],
  )
  await audit(db, me.email, 'video.create', id, { title: v.title })
  return c.json(toItem(row), 201)
})

admin.patch('/videos/:id', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const id = c.req.param('id')
  const [current] = await db.query('select * from videos where id = $1', [id])
  if (!current) fail(404, 'Video not found.')
  const input = await body(c)
  const v = await readVideoInput(db, input, true)
  const sets: string[] = []
  const params: unknown[] = []
  const set = (column: string, value: unknown) => {
    params.push(value)
    sets.push(`${column} = $${params.length}`)
  }
  let source = current.source as ParsedLink['source'], externalId = current.external_id as string, knownUrl = current.url as string
  if ('url' in input) {
    const parsed = await resolveLink(str(input.url, 500))
    if (!parsed) fail(400, LINK_HELP)
    const [dup] = await db.query('select id from videos where source = $1 and external_id = $2 and id <> $3', [parsed.source, parsed.externalId, id])
    if (dup) fail(409, 'Another catalog item already uses that link.', { id: dup.id })
    source = parsed.source
    externalId = parsed.externalId
    knownUrl = parsed.url
    set('source', source)
    set('external_id', externalId)
    set('thumbnail_url', await storedThumbnail(parsed))
  }
  const columns: Record<keyof VideoInput, string> = {
    kind: 'kind', title: 'title', channel: 'channel', duration: 'duration', category: 'category', age: 'age',
    description: 'description', via: 'via', homeRows: 'home_rows', status: 'status', sortOrder: 'sort_order',
  }
  for (const [key, column] of Object.entries(columns)) if (key in v) set(column, v[key as keyof VideoInput])
  set('url', watchUrl(source, externalId, (v.kind ?? current.kind) as Kind, knownUrl))
  params.push(id)
  const [row] = await db.query(`update videos set ${sets.join(', ')}, updated_at = now() where id = $${params.length} returning *`, params)
  await audit(db, me.email, 'video.update', id, { title: row.title, fields: Object.keys(input) })
  return c.json(toItem(row))
})

admin.delete('/videos/:id', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const [row] = await db.query('delete from videos where id = $1 returning title', [c.req.param('id')])
  if (!row) fail(404, 'Video not found.')
  await audit(db, me.email, 'video.delete', c.req.param('id'), { title: row.title })
  return c.json({ ok: true })
})

// ---------- Categories ----------

admin.get('/categories', async (c) => {
  await requireAdmin(c)
  const rows = await c.get('db').query(
    `select c.name, c.sort_order as "sortOrder", count(v.id)::int as videos
     from categories c left join videos v on v.category = c.name group by c.name order by c.sort_order, c.name`,
  )
  const looks = new Map((await loadCategoryInfo(c.get('db'))).map((i) => [i.name, i]))
  return c.json({ categories: rows.map((r) => ({ ...r, ...looks.get(r.name) })) })
})

admin.post('/categories', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const name = str((await body(c)).name, 60)
  if (!name) fail(400, 'Enter a category name.')
  const [exists] = await db.query('select 1 from categories where lower(name) = lower($1)', [name])
  if (exists) fail(409, 'That category already exists.')
  await db.query('insert into categories (name, sort_order) values ($1, (select coalesce(max(sort_order), -1) + 1 from categories))', [name])
  await audit(db, me.email, 'category.create', name)
  return c.json({ name }, 201)
})

/** Body: any of { name, icon, color, featured }. */
admin.patch('/categories/:name', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const oldName = c.req.param('name')
  const input = await body(c)
  const [current] = await db.query('select name from categories where name = $1', [oldName])
  if (!current) fail(404, 'Category not found.')
  const sets: string[] = []
  const params: unknown[] = []
  const set = (column: string, value: unknown) => {
    params.push(value)
    sets.push(`${column} = $${params.length}`)
  }
  let name = oldName
  if (input.name !== undefined) {
    name = str(input.name, 60)
    if (!name) fail(400, 'Enter a category name.')
    const [clash] = await db.query('select 1 from categories where lower(name) = lower($1) and name <> $2', [name, oldName])
    if (clash) fail(409, 'That category already exists.')
    if (name !== oldName) set('name', name)
  }
  if (input.icon !== undefined) {
    if (!ICON_NAMES.includes(input.icon as IconName)) fail(400, 'Pick one of the listed icons.')
    set('icon', input.icon)
  }
  if (input.color !== undefined) {
    if (typeof input.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(input.color)) fail(400, 'Colour must look like #a1b2c3.')
    set('color', input.color.toLowerCase())
  }
  if (input.featured !== undefined) set('featured', input.featured === true)
  if (sets.length) {
    params.push(oldName)
    await db.query(`update categories set ${sets.join(', ')} where name = $${params.length}`, params)
  }
  await audit(db, me.email, name !== oldName ? 'category.rename' : 'category.update', name, { from: oldName, fields: Object.keys(input) })
  return c.json({ name })
})

/** Combines a category into another: its videos move over and it is removed. Body: { into }. */
admin.post('/categories/:name/merge', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const name = c.req.param('name')
  const input = await body(c)
  const into = str(input.into, 60)
  if (!into || into === name) fail(400, 'Choose another category to combine it with.')
  const found = await db.query<{ name: string }>('select name from categories where name = any($1)', [[name, into]])
  if (!found.some((r) => r.name === name)) fail(404, 'Category not found.')
  if (!found.some((r) => r.name === into)) fail(400, 'Choose an existing category.')
  let moved = 0
  await db.transaction(async (tx) => {
    moved = (await tx.query('update videos set category = $1 where category = $2 returning id', [into, name])).length
    await tx.query('delete from categories where name = $1', [name])
  })
  await audit(db, me.email, 'category.merge', into, { from: name, moved })
  return c.json({ into, moved })
})

/** Body: { names: [...] } in the new order. */
admin.post('/categories/order', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const names = (await body(c)).names
  if (!Array.isArray(names) || !names.every((n) => typeof n === 'string')) fail(400, 'Send the category names in order.')
  await db.transaction(async (tx) => {
    for (const [i, n] of (names as string[]).slice(0, 500).entries()) await tx.query('update categories set sort_order = $1 where name = $2', [i, n])
  })
  await audit(db, me.email, 'category.reorder', null)
  return c.json({ ok: true })
})

admin.delete('/categories/:name', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const name = c.req.param('name')
  const [{ used }] = await db.query<{ used: number }>('select count(*)::int as used from videos where category = $1', [name])
  if (used) fail(409, `${used} item(s) still use this category. Move them first.`)
  const [row] = await db.query('delete from categories where name = $1 returning name', [name])
  if (!row) fail(404, 'Category not found.')
  await audit(db, me.email, 'category.delete', name)
  return c.json({ ok: true })
})
