// CMS API for the site's design: settings, uploaded images. Every route needs a signed-in admin.
import { audit, body, fail, requireAdmin, router, str } from '../http.js'
import { newId } from '../security.js'
import { DEFAULT_SITE, type SiteSettings } from '../../shared/site.js'
import { MAX_IMAGE_BYTES, loadSite, saveSite, sniffImage } from '../site.js'

export const design = router()

design.get('/site', async (c) => {
  await requireAdmin(c)
  return c.json({ site: await loadSite(c.get('db')), defaults: DEFAULT_SITE })
})

design.put('/site', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const input = await body(c)
  const before = await loadSite(db)
  const site = await saveSite(db, input, me.email)
  const changed = (Object.keys(site) as (keyof SiteSettings)[]).filter((k) => JSON.stringify(site[k]) !== JSON.stringify(before[k]))
  await audit(db, me.email, 'site.update', null, { parts: changed })
  return c.json({ site: await loadSite(db) })
})

// ---------- Media library ----------

design.get('/media', async (c) => {
  await requireAdmin(c)
  const rows = await c.get('db').query(`select id, name, mime, size, created_at as "createdAt" from media order by created_at desc`)
  return c.json({ media: rows.map((r) => ({ ...r, url: `/api/media/${r.id}` })) })
})

/** Body: { name, data } where data is the image as base64 (a data: URL is fine too). */
design.post('/media', async (c) => {
  const me = await requireAdmin(c)
  if (Number(c.req.header('content-length') ?? 0) > MAX_IMAGE_BYTES * 1.5) fail(400, 'Images can be up to 2 MB.')
  const input = await body(c)
  const name = str(input.name, 120) || 'image'
  const raw = typeof input.data === 'string' ? input.data.replace(/^data:[^,]*,/, '') : ''
  if (!raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) fail(400, 'Send the image as base64.')
  const bytes = Buffer.from(raw, 'base64')
  if (bytes.length > MAX_IMAGE_BYTES) fail(400, 'Images can be up to 2 MB.')
  const mime = sniffImage(bytes)
  if (!mime) fail(400, 'Use a PNG, JPG, GIF, WebP or ICO image.')
  const id = `${newId('img')}.${{ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/x-icon': 'ico' }[mime]}`
  const db = c.get('db')
  await db.query('insert into media (id, name, mime, size, data) values ($1,$2,$3,$4,$5)', [id, name, mime, bytes.length, bytes])
  await audit(db, me.email, 'media.upload', id, { title: name })
  return c.json({ id, name, mime, size: bytes.length, url: `/api/media/${id}` }, 201)
})

design.delete('/media/:id', async (c) => {
  const me = await requireAdmin(c)
  const db = c.get('db')
  const [row] = await db.query('delete from media where id = $1 returning name', [c.req.param('id')])
  if (!row) fail(404, 'Image not found.')
  await audit(db, me.email, 'media.delete', c.req.param('id'), { title: row.name })
  return c.json({ ok: true })
})
