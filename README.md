# KIDSTube

A safe video app for children: hand-picked YouTube videos, YouTube Shorts and Instagram reels, with a Parent Zone and a content management system (CMS).

| Part | Where | What it is |
|---|---|---|
| Kids app | `/` | React app: home, explore, video player, Shorts feed, Parent Zone |
| CMS | `/cms` | Admin site: videos, shorts, reels and categories, plus the whole site design (colours, logo, font, home page, menu, texts, features) |
| API | `/api/*` | Node.js (Hono) server backed by PostgreSQL |

## Run it locally

```bash
npm install
cp .env.example .env      # then set ADMIN_EMAIL and ADMIN_PASSWORD
npm run dev               # app, CMS and API together on http://localhost:5173
```

Without `DATABASE_URL`, the API uses **PGlite** (PostgreSQL compiled to WebAssembly) stored in `.data/pglite`, so nothing needs installing. To use a real PostgreSQL server, set `DATABASE_URL`. The schema is created and filled with the starter catalog on first start.

The first CMS account is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (at least 10 characters) when the database has no admin yet.

Other commands:

```bash
npm test            # API tests (in-memory PostgreSQL)
npm run build       # type-check and build the web app
npm run start:api   # run only the API on :8787 (PORT to change)
```

## Deploy on Vercel

1. Create a PostgreSQL database (Neon, Supabase, Vercel Postgres…) and copy its connection string.
2. In the Vercel project settings, add `DATABASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Deploy. `vercel.json` serves the API from `api/index.ts` and everything else from the built app.

Without `DATABASE_URL` the API still runs on Vercel, but in memory: CMS changes are lost whenever the function restarts.

## Site design in the CMS

**Site design** in the CMS changes the kids app without touching code, with a live preview (computer, tablet, phone) before you publish:

- **Brand & colours**: site name, tab title, logo, tab icon, ready-made colour sets or your own six colours, font, corner roundness, and custom CSS for anything else.
- **Home page**: add, remove, hide and reorder sections (announcement bar, featured banner, Shorts shelf, continue watching, rows of videos by tag, category, platform or source site, category tiles); edit their titles and the banner's text, colours, picture and video.
- **Menu**: the side menu's items, labels, icons, order and what each opens.
- **Texts**: every heading, button and message in the app.
- **Features & defaults**: switch Shorts, Explore, Favorites, History, search, the age filter or Parent Zone on or off; set Parent Zone starting values (screen time, age group, search, Safe Kids Mode) and the profile name.

**Categories** also sets each category's icon, tile colour, order and whether it shows as a tile. **Media library** stores uploaded pictures (PNG, JPG, GIF, WebP, ICO, up to 2 MB) in the database.

Settings are stored in the `site_settings` table and sent to the app with the catalog. Browsers always fetch them fresh; a CDN may keep them for 15 seconds.

## API

Public (published content only):

| Method | Path | Returns |
|---|---|---|
| GET | `/api/catalog` | `{ categories, categoryInfo, videos, shorts, site }`: everything the app needs |
| GET | `/api/site` | the site design settings |
| GET | `/api/media/:id` | an uploaded picture |
| GET | `/api/videos?kind=video\|short&category=&age=3-5\|6-8\|9-12&source=youtube\|instagram&q=&limit=&offset=` | `{ total, items }` |
| GET | `/api/videos/:id` | one item |
| GET | `/api/categories` | `{ categories }` |
| GET | `/api/health` | `{ ok, storage }` |

Each item carries `url` (where the video lives on YouTube or Instagram), `embedUrl`, `thumbnail`, `title`, `channel`, `category`, `age`, `via` (site it was picked from) and `homeRows`.

CMS (needs a signed-in admin; HttpOnly cookie, same-origin writes only, login rate-limited):
`POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/me`, `GET /api/admin/stats`,
`GET|POST /api/admin/videos`, `PATCH|DELETE /api/admin/videos/:id`, `POST /api/admin/lookup` (reads a pasted link and fetches YouTube title and channel),
`GET|POST /api/admin/categories`, `PATCH|DELETE /api/admin/categories/:name` (name, icon, colour, tile), `POST /api/admin/categories/order`,
`GET|PUT /api/admin/site`, `GET|POST /api/admin/media`, `DELETE /api/admin/media/:id`.

## Where things are

- `shared/catalog.ts`: types, link parsing, starter catalog (also the app's offline fallback)
- `shared/site.ts`: site design settings, their defaults and validation
- `server/`: API (`app.ts`, `routes/public.ts`, `routes/admin.ts`, `routes/design.ts`, `site.ts`), database (`db.ts`, `schema.ts`, `seed.ts`), `security.ts`
- `api/index.ts`: Vercel entry point
- `src/App.tsx`: kids app; `src/cms/`: CMS (`SiteDesign.tsx` for Site design and Media library)
- Parent Zone settings, favorites, history and screen time are stored in the browser on each device.
