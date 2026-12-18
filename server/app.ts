import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { getDb, type Db } from './db.js'
import type { Env } from './http.js'
import { admin } from './routes/admin.js'
import { design } from './routes/design.js'
import { pinReset } from './routes/pinReset.js'
import { publicApi } from './routes/public.js'

export function createApp(dbProvider: () => Promise<Db> = getDb) {
  const app = new Hono<Env>().basePath('/api')

  app.use(secureHeaders())
  app.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    // Cookie-authenticated writes must come from our own pages (CSRF protection).
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin')
      const host = c.req.header('x-forwarded-host') ?? c.req.header('host')
      if (origin && host && new URL(origin).host !== host) return c.json({ error: 'Cross-site request blocked.' }, 403)
    }
    c.set('db', await dbProvider())
    await next()
  })

  app.get('/health', async (c) => {
    const db = c.get('db')
    await db.query('select 1')
    return c.json({ ok: true, storage: db.kind, persistent: db.kind !== 'pglite-memory' })
  })

  app.route('/', publicApi)
  app.route('/pin-reset', pinReset)
  app.route('/admin', admin)
  app.route('/admin', design)

  app.notFound((c) => c.json({ error: 'Not found.' }, 404))
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse()
    console.error(err)
    return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500)
  })
  return app
}
