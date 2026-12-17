// Site settings and category looks, as stored in the database.
import { ICON_NAMES, normalizeSite, type CategoryInfo, type IconName, type SiteSettings } from '../shared/site.js'
import type { Db } from './db.js'

const SITE_ID = 'site'
const PASTELS = ['#e4dcff', '#c8e9ff', '#bdf2cf', '#ffe7a3', '#ffd1cc', '#d9c8ff', '#ffe0b8', '#d4f3ef']

export async function loadSite(db: Db): Promise<SiteSettings & { updatedAt: string | null }> {
  const [row] = await db.query<{ value: unknown; updated_at: Date | string }>('select value, updated_at from site_settings where id = $1', [SITE_ID])
  return { ...normalizeSite(row?.value), updatedAt: row ? new Date(row.updated_at).toISOString() : null }
}

export async function saveSite(db: Db, input: unknown, actor: string): Promise<SiteSettings> {
  const site = normalizeSite(input)
  await db.query(
    `insert into site_settings (id, value, updated_at, updated_by) values ($1, $2::jsonb, now(), $3)
     on conflict (id) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`,
    [SITE_ID, JSON.stringify(site), actor],
  )
  return site
}

export async function loadCategoryInfo(db: Db): Promise<CategoryInfo[]> {
  const rows = await db.query<{ name: string; icon: string | null; color: string | null; featured: boolean }>(
    'select name, icon, color, featured from categories order by sort_order, name',
  )
  return rows.map((r, i) => ({
    name: r.name,
    icon: ICON_NAMES.includes(r.icon as IconName) ? (r.icon as IconName) : 'Sparkles',
    color: r.color && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : PASTELS[i % PASTELS.length],
    featured: Boolean(r.featured),
  }))
}

// ---------- Uploaded images ----------

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

/** Works out the image type from the file's first bytes (never trusts the name or the browser). */
export function sniffImage(bytes: Uint8Array): string | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b)
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x47, 0x49, 0x46, 0x38)) return 'image/gif'
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp'
  if (starts(0x00, 0x00, 0x01, 0x00)) return 'image/x-icon'
  return null
}
