// Serves the built app (dist/) and the API from one port, e.g. behind a tunnel for testing on a phone.
// Run `npm run build` first, then `npm start`. The Android test app (android/) is offered at /kidstube.apk.
import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createApp } from './app.js'

if (existsSync('.env')) process.loadEnvFile('.env')

const api = createApp()
const site = new Hono()

site.all('/api/*', (c) => api.fetch(c.req.raw))
site.get(
  '/kidstube.apk',
  serveStatic({
    path: 'android/build/kidstube.apk',
    onFound: (_path, c) => {
      c.header('Content-Type', 'application/vnd.android.package-archive')
      c.header('Content-Disposition', 'attachment; filename="kidstube.apk"')
    },
  }),
)
// Built files have a content hash in their name: phones can keep them, so the app opens fast.
site.use('/assets/*', async (c, next) => { await next(); c.header('Cache-Control', 'public, max-age=31536000, immutable') })
// Everything else (the page itself) is checked for a newer version on each visit.
site.use('*', async (c, next) => { await next(); if (!c.req.path.startsWith('/assets/') && !c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-cache') })
site.use('/*', serveStatic({ root: 'dist' }))
site.get('*', serveStatic({ path: 'dist/index.html' })) // app routes such as /cms

const port = Number(process.env.PORT || 8080)
serve({ fetch: site.fetch, port }, () => console.log(`KIDSTube app and API on http://localhost:${port}`))
