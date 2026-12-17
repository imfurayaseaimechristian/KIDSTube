// Public API used by the KIDSTube app. Only published content is returned.
import type { Context } from 'hono'
import { AGES } from '../../shared/catalog.js'
import { fail, int, router, str, toItem } from '../http.js'
import { loadCategoryInfo, loadSite } from '../site.js'

export const publicApi = router()

/**
 * Browsers always re-check (so a reload right after publishing in the CMS shows the change);
 * the CDN in front (e.g. Vercel) may keep a copy for 15 s to spare the database.
 * stale-while-revalidate is only given to the CDN: browsers would otherwise show the old copy.
 */
const shortCdnCache = (c: Context) => {
  c.header('Cache-Control', 'public, max-age=0, must-revalidate')
  c.header('CDN-Cache-Control', 'public, max-age=15, stale-while-revalidate=30')
}

publicApi.get('/categories', async (c) => {
  const rows = await c.get('db').query<{ name: string }>('select name from categories order by sort_order, name')
  return c.json({ categories: rows.map((r) => r.name) })
})

/** Everything the app needs in one request. */
publicApi.get('/catalog', async (c) => {
  const db = c.get('db')
  const [categoryInfo, rows, site] = await Promise.all([
    loadCategoryInfo(db),
    db.query(`select * from videos where status = 'published' order by sort_order, created_at`),
    loadSite(db),
  ])
  const items = rows.map(toItem)
  shortCdnCache(c)
  return c.json({
    categories: categoryInfo.map((r) => r.name),
    categoryInfo,
    videos: items.filter((v) => v.kind === 'video'),
    shorts: items.filter((v) => v.kind === 'short'),
    site,
  })
})

/** GET /api/videos?kind=video|short&category=Science&age=6-8&source=youtube&q=dino&limit=50&offset=0 */
publicApi.get('/videos', async (c) => {
  const where = [`status = 'published'`]
  const params: unknown[] = []
  const add = (sql: string, value: unknown) => {
    params.push(value)
    where.push(sql.replace('?', `$${params.length}`))
  }
  const kind = c.req.query('kind')
  if (kind) {
    if (kind !== 'video' && kind !== 'short') fail(400, 'kind must be "video" or "short".')
    add('kind = ?', kind)
  }
  const source = c.req.query('source')
  if (source) add('source = ?', source)
  const category = str(c.req.query('category'), 80)
  if (category) add('category = ?', category)
  const age = c.req.query('age')
  if (age) {
    if (!AGES.includes(age as never)) fail(400, 'age must be 3-5, 6-8 or 9-12.')
    add('age = ?', age)
  }
  const q = str(c.req.query('q'), 100)
  if (q) {
    params.push(`%${q}%`)
    where.push(`(title ilike $${params.length} or channel ilike $${params.length})`)
  }
  const limit = int(Number(c.req.query('limit') ?? 50), 1, 200, 50)
  const offset = int(Number(c.req.query('offset') ?? 0), 0, 100000, 0)
  const db = c.get('db')
  const sql = `from videos where ${where.join(' and ')}`
  const [rows, [{ total }]] = await Promise.all([
    db.query(`select * ${sql} order by sort_order, created_at limit ${limit} offset ${offset}`, params),
    db.query<{ total: number }>(`select count(*)::int as total ${sql}`, params),
  ])
  return c.json({ total, limit, offset, items: rows.map(toItem) })
})

publicApi.get('/videos/:id', async (c) => {
  const [row] = await c.get('db').query(`select * from videos where id = $1 and status = 'published'`, [c.req.param('id')])
  if (!row) fail(404, 'Video not found.')
  return c.json(toItem(row))
})

/** The site's look and wording (also included in /catalog). */
publicApi.get('/site', async (c) => {
  shortCdnCache(c)
  return c.json(await loadSite(c.get('db')))
})

/** Images uploaded in the CMS (logo, banner art...). Ids never change, so they can be cached for good. */
publicApi.get('/media/:id', async (c) => {
  const [row] = await c.get('db').query<{ mime: string; data: Uint8Array }>('select mime, data from media where id = $1', [c.req.param('id')])
  if (!row) fail(404, 'Image not found.')
  c.header('Content-Type', row.mime)
  c.header('Cache-Control', 'public, max-age=31536000, immutable')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Content-Security-Policy', "default-src 'none'; sandbox")
  return c.body(new Uint8Array(row.data))
})
