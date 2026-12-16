import { getRequestListener } from '@hono/node-server'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'

/** Serves the KIDSTube API (server/app.ts) from the Vite dev server, so `npm run dev` runs everything. */
function kidstubeApi(): Plugin {
  const mount = (server: ViteDevServer | { ssrLoadModule?: undefined }, load: () => Promise<any>) =>
    async (req: any, res: any, next: () => void) => {
      if (!req.url?.startsWith('/api')) return next()
      try {
        const { createApp } = await load()
        const holder = globalThis as any
        holder.__kidstubeApp ??= new WeakMap()
        let app = holder.__kidstubeApp.get(createApp)
        if (!app) holder.__kidstubeApp.set(createApp, (app = createApp()))
        await getRequestListener(app.fetch)(req, res)
      } catch (error) {
        if ('ssrFixStacktrace' in server) (server as ViteDevServer).ssrFixStacktrace(error as Error)
        console.error(error)
        res.statusCode = 500
        res.end(JSON.stringify({ error: 'API failed to load. See the dev server console.' }))
      }
    }
  return {
    name: 'kidstube-api',
    configureServer(server) {
      server.middlewares.use(mount(server, () => server.ssrLoadModule('/server/app.ts')))
    },
  }
}

export default defineConfig(({ mode }) => {
  // Make .env values (DATABASE_URL, ADMIN_EMAIL, ...) visible to the API during development.
  // Variables set in the real environment win; .env is re-read on every config reload.
  const holder = globalThis as typeof globalThis & { __kidstubeShellEnv?: Record<string, string | undefined> }
  holder.__kidstubeShellEnv ??= { ...process.env }
  Object.assign(process.env, { ...loadEnv(mode, process.cwd(), ''), ...holder.__kidstubeShellEnv })
  return {
    plugins: [react(), tailwindcss(), kidstubeApi()],
    ssr: { external: ['@electric-sql/pglite', 'pg'] },
  }
})
