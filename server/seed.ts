import { SEED_CATALOG, otherPlatformItems, type CatalogItem } from '../shared/catalog.js'
import { CATEGORY_STYLE_DEFAULTS, FEATURED_CATEGORY_DEFAULTS } from '../shared/site.js'
import type { Db } from './db.js'
import { hashSecret, newId, verifySecret } from './security.js'

async function insertItems(db: Db, items: CatalogItem[]) {
  for (const v of items)
    await db.query(
      `insert into videos (id, kind, source, external_id, url, title, channel, duration, category, age, description, via, home_rows, status, sort_order, thumbnail_url)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) on conflict do nothing`,
      [v.id, v.kind, v.source, v.externalId, v.url, v.title, v.channel, v.duration, v.category, v.age, v.description, v.via, v.homeRows, v.status, v.sortOrder, v.thumbnail || null],
    )
}

/**
 * Starter content, added in named batches. Each batch is added once; anything an admin
 * later deletes stays deleted.
 */
const BATCHES: { name: string; apply: (db: Db) => Promise<void> }[] = [
  {
    name: 'v1-youtube',
    apply: async (db) => {
      for (const [i, name] of SEED_CATALOG.categories.entries())
        await db.query('insert into categories (name, sort_order) values ($1, $2) on conflict do nothing', [name, i])
      await insertItems(db, [...SEED_CATALOG.videos, ...SEED_CATALOG.shorts].filter((v) => v.source === 'youtube'))
    },
  },
  { name: 'v2-more-platforms', apply: (db) => insertItems(db, otherPlatformItems()) },
  {
    // icons, colours and the tiles shown on the home and Explore pages
    name: 'v3-category-style',
    apply: async (db) => {
      for (const [name, style] of Object.entries(CATEGORY_STYLE_DEFAULTS))
        await db.query('update categories set icon = coalesce(icon, $2), color = coalesce(color, $3), featured = featured or $4 where name = $1', [
          name, style.icon, style.color, FEATURED_CATEGORY_DEFAULTS.includes(name),
        ])
    },
  },
]

export async function seedDatabase(db: Db) {
  // Databases created before batches existed already hold v1.
  const [{ count }] = await db.query<{ count: number }>('select count(*)::int as count from categories')
  if (count > 0) await db.query(`insert into seed_batches (name) values ('v1-youtube') on conflict do nothing`)
  const done = new Set((await db.query<{ name: string }>('select name from seed_batches')).map((r) => r.name))
  for (const batch of BATCHES) {
    if (done.has(batch.name)) continue
    await db.transaction(async (tx) => {
      await batch.apply(tx)
      await tx.query('insert into seed_batches (name) values ($1) on conflict do nothing', [batch.name])
    })
  }
  await ensureAdmin(db)
}

/**
 * The CMS account in ADMIN_EMAIL / ADMIN_PASSWORD is kept in step with those variables:
 * created if missing, and its password updated when ADMIN_PASSWORD changes (applied on
 * the next server start). Other admins in the database are left alone.
 */
async function ensureAdmin(db: Db) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password) {
    const [{ count }] = await db.query<{ count: number }>('select count(*)::int as count from admins')
    if (count === 0) console.warn('[kidstube] No CMS admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD to create one.')
    return
  }
  if (password.length < 10) {
    console.warn('[kidstube] ADMIN_PASSWORD must be at least 10 characters; CMS admin not created or updated.')
    return
  }
  const [existing] = await db.query<{ id: string; password_hash: string }>('select id, password_hash from admins where email = $1', [email])
  if (!existing) {
    await db.query('insert into admins (id, email, name, password_hash) values ($1,$2,$3,$4) on conflict (email) do nothing', [
      newId('adm'),
      email,
      process.env.ADMIN_NAME?.trim() || 'KIDSTube Admin',
      await hashSecret(password),
    ])
    return
  }
  if (await verifySecret(password, existing.password_hash)) return
  // Password changed in the environment: update it, sign out old sessions, lift any login lockout.
  await db.query('update admins set password_hash = $1 where id = $2', [await hashSecret(password), existing.id])
  await db.query('delete from admin_sessions where admin_id = $1', [existing.id])
  await db.query("delete from rate_limits where key like 'cms-login:%:' || $1", [email])
  console.log(`[kidstube] CMS password for ${email} updated from ADMIN_PASSWORD.`)
}
