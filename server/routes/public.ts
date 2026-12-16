// Public API used by the KIDSTube app. Only published content is returned.
import { AGES } from '../../shared/catalog.js'
import { fail, int, router, str, toItem } from '../http.js'

export const publicApi = router()

publicApi.get('/categories', async (c) => {
  const rows = await c.get('db').query<{ name: string }>('select name from categories order by sort_order, name')
  return c.json({ categories: rows.map((r) => r.name) })
})

/** Everything the app needs in one request. */
publicApi.get('/catalog', async (c) => {
  const db = c.get('db')
  const [categories, rows] = await Promise.all([
    db.query<{ name: string }>('select name from categories order by sort_order, name'),
    db.query(`select * from videos where status = 'published' order by sort_order, created_at`),
  ])
  const items = rows.map(toItem)
  // Browsers always re-check; a CDN may keep it 15 s, so CMS edits show up almost at once.
  c.header('Cache-Control', 'public, max-age=0, s-maxage=15, stale-while-revalidate=30')
  return c.json({ categories: categories.map((r) => r.name), videos: items.filter((v) => v.kind === 'video'), shorts: items.filter((v) => v.kind === 'short') })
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
