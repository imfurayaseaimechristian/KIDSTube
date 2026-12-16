// Standalone API server (e.g. `npm run start:api` behind your own web server).
// During `npm run dev` the API is served by Vite instead — see vite.config.ts.
import { serve } from '@hono/node-server'
import { createApp } from './app.js'

const port = Number(process.env.PORT || 8787)
serve({ fetch: createApp().fetch, port }, () => console.log(`KIDSTube API listening on http://localhost:${port}/api`))
