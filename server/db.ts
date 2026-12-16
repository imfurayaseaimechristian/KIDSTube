// Database access. Production uses PostgreSQL (DATABASE_URL). Without it, the API
// runs on PGlite — real Postgres compiled to WebAssembly — so local development
// needs no installation. One SQL dialect, one code path.

import { SCHEMA_SQL } from './schema.js'
import { seedDatabase } from './seed.js'

export type Row = Record<string, any>

export interface Db {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>
  exec(sql: string): Promise<void>
  /** Runs fn inside a transaction; the db handed to fn must be used for every statement. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>
  readonly kind: 'postgres' | 'pglite-file' | 'pglite-memory'
}

async function createPostgres(url: string): Promise<Db> {
  const { default: pg } = await import('pg')
  const pool = new pg.Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_SIZE || 5),
    ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  })
  const wrap = (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Row[] }> }): Db => ({
    kind: 'postgres',
    async query(sql, params) {
      return (await client.query(sql, params)).rows as any
    },
    async exec(sql) {
      await client.query(sql)
    },
    transaction: async () => {
      throw new Error('Nested transactions are not supported')
    },
  })
  const db = wrap(pool)
  return {
    ...db,
    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(wrap(client))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
  }
}

async function createPglite(dataDir: string | undefined): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite')
  const pglite = dataDir ? new PGlite(dataDir) : new PGlite()
  await pglite.waitReady
  const kind = dataDir ? 'pglite-file' : 'pglite-memory'
  const wrap = (client: Pick<typeof pglite, 'query' | 'exec'>): Db => ({
    kind,
    async query(sql, params) {
      return (await client.query(sql, params as any[])).rows as any
    },
    async exec(sql) {
      await client.exec(sql)
    },
    transaction: async () => {
      throw new Error('Nested transactions are not supported')
    },
  })
  return {
    ...wrap(pglite),
    transaction: (fn) => pglite.transaction((tx) => fn(wrap(tx))),
  }
}

// Kept on globalThis so dev-server module reloads reuse the open database.
const holder = globalThis as typeof globalThis & { __kidstubeDb?: Promise<Db> | null }

/** Returns the shared, migrated and seeded database. Safe to call on every request. */
export function getDb(): Promise<Db> {
  let ready = holder.__kidstubeDb
  if (!ready) {
    ready = holder.__kidstubeDb = (async () => {
      const url = process.env.DATABASE_URL
      let db: Db
      if (url) db = await createPostgres(url)
      else {
        // Serverless platforms have a read-only filesystem: fall back to memory there.
        const serverless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
        const dir = process.env.PGLITE_DIR ?? (serverless ? undefined : '.data/pglite')
        if (dir) {
          const { mkdirSync } = await import('node:fs')
          mkdirSync(dir, { recursive: true })
        }
        db = await createPglite(dir || undefined)
      }
      await db.exec(SCHEMA_SQL)
      await seedDatabase(db)
      return db
    })()
    ready.catch(() => {
      holder.__kidstubeDb = null // let the next request retry instead of failing forever
    })
  }
  return ready
}

/** For tests: a fresh in-memory database. */
export async function createTestDb(): Promise<Db> {
  const db = await createPglite(undefined)
  await db.exec(SCHEMA_SQL)
  await seedDatabase(db)
  return db
}
