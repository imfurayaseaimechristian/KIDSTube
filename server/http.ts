import type { Context } from 'hono'
import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { embedUrl, thumbnailUrl, type CatalogItem, type HomeRow } from '../shared/catalog.js'
import type { Db, Row } from './db.js'
import { readAdminSession } from './security.js'

export type Env = { Variables: { db: Db } }
export const router = () => new Hono<Env>()

export const ADMIN_COOKIE = 'kt_cms'

export function fail(status: 400 | 401 | 403 | 404 | 409 | 429, message: string, extra: Record<string, unknown> = {}): never {
  throw new HTTPException(status, { res: Response.json({ error: message, ...extra }, { status }) })
}

const isSecure = (c: Context) => (c.req.header('x-forwarded-proto') ?? new URL(c.req.url).protocol.replace(':', '')) === 'https'

export function setSessionCookie(c: Context, token: string, maxAge: number) {
  setCookie(c, ADMIN_COOKIE, token, { path: '/api', httpOnly: true, sameSite: 'Lax', secure: isSecure(c), maxAge })
}
export function clearSessionCookie(c: Context) {
  deleteCookie(c, ADMIN_COOKIE, { path: '/api', secure: isSecure(c) })
}
export const sessionToken = (c: Context) => getCookie(c, ADMIN_COOKIE)

/** Reads a JSON body as a plain object; anything else is a 400. */
export async function body(c: Context): Promise<Record<string, unknown>> {
  try {
    const value = await c.req.json()
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  } catch {
    /* fall through */
  }
  fail(400, 'Expected a JSON object body.')
}

export const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
export const int = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback
export const clientKey = (c: Context) =>
  (c.req.header('x-forwarded-for')?.split(',')[0].trim() || c.req.header('x-real-ip') || 'local').slice(0, 64)

export async function requireAdmin(c: Context<Env>) {
  const admin = await readAdminSession(c.get('db'), sessionToken(c))
  if (!admin) fail(401, 'Please sign in to the CMS.', { code: 'admin_required' })
  return admin
}

export async function audit(db: Db, actor: string, action: string, target: string | null, details: Record<string, unknown> = {}) {
  await db.query('insert into audit_log (actor, action, target, details) values ($1,$2,$3,$4::jsonb)', [actor, action, target, JSON.stringify(details)])
}

/** Database row -> API shape. */
export function toItem(row: Row): CatalogItem {
  return {
    id: row.id,
    kind: row.kind,
    source: row.source,
    externalId: row.external_id,
    url: row.url,
    embedUrl: embedUrl(row.source, row.external_id),
    thumbnail: row.thumbnail_url || thumbnailUrl(row.source, row.external_id, row.kind),
    title: row.title,
    channel: row.channel,
    duration: row.duration,
    category: row.category,
    age: row.age,
    description: row.description,
    via: row.via,
    homeRows: (row.home_rows ?? []) as HomeRow[],
    status: row.status,
    sortOrder: row.sort_order,
  }
}
