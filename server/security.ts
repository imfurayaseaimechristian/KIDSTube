import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import type { Db } from './db.js'

// ---------- Password hashing (scrypt, per-password salt) ----------

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 }

function scrypt(secret: string, salt: Buffer, N: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(secret, salt, keylen, { N, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key))),
  )
}

/** Returns a self-describing verifier: scrypt$N$r$p$salt$hash */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(secret, salt, SCRYPT.N, SCRYPT.r, SCRYPT.p, SCRYPT.keylen)
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64url'), key.toString('base64url')].join('$')
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$')
  if (algo !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64url')
  const actual = await scrypt(secret, Buffer.from(salt, 'base64url'), Number(n), Number(r), Number(p), expected.length)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export const newId = (prefix: string) => `${prefix}_${randomBytes(9).toString('base64url')}`
export const newToken = () => randomBytes(32).toString('base64url')
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

// ---------- CMS sessions (opaque cookie token; only its hash is stored) ----------

export const ADMIN_SESSION_HOURS = 12

export async function createAdminSession(db: Db, adminId: string) {
  const token = newToken()
  const maxAge = ADMIN_SESSION_HOURS * 3600
  await db.query(`insert into admin_sessions (token_hash, admin_id, expires_at) values ($1, $2, now() + make_interval(secs => $3::int))`, [
    sha256(token),
    adminId,
    maxAge,
  ])
  await db.query('delete from admin_sessions where expires_at < now()')
  return { token, maxAge }
}

export async function readAdminSession(db: Db, token: string | undefined) {
  if (!token || token.length > 200) return null
  const rows = await db.query<{ id: string; email: string; name: string }>(
    `select a.id, a.email, a.name from admin_sessions s join admins a on a.id = s.admin_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [sha256(token)],
  )
  return rows[0] ?? null
}

export async function deleteAdminSession(db: Db, token: string | undefined) {
  if (token) await db.query('delete from admin_sessions where token_hash = $1', [sha256(token)])
}

// ---------- Login rate limiting (stored in the database, so it works across instances) ----------

const LOGIN_LIMIT = { maxFailures: 8, windowMinutes: 15, lockMinutes: 15 }

/** Seconds remaining if the key is locked, otherwise 0. */
export async function lockedFor(db: Db, key: string): Promise<number> {
  const rows = await db.query<{ seconds: number }>(
    `select greatest(0, ceil(extract(epoch from (locked_until - now()))))::int as seconds
     from rate_limits where key = $1 and locked_until > now()`,
    [key],
  )
  return rows[0]?.seconds ?? 0
}

export async function recordFailure(db: Db, key: string) {
  const rows = await db.query<{ failures: number }>(
    `insert into rate_limits (key, failures, window_start) values ($1, 1, now())
     on conflict (key) do update set
       failures = case when rate_limits.window_start < now() - make_interval(mins => $2::int)
                         or (rate_limits.locked_until is not null and rate_limits.locked_until <= now())
                  then 1 else rate_limits.failures + 1 end,
       window_start = case when rate_limits.window_start < now() - make_interval(mins => $2::int)
                         or (rate_limits.locked_until is not null and rate_limits.locked_until <= now())
                  then now() else rate_limits.window_start end,
       locked_until = null
     returning failures`,
    [key, LOGIN_LIMIT.windowMinutes],
  )
  if ((rows[0]?.failures ?? 1) >= LOGIN_LIMIT.maxFailures)
    await db.query(`update rate_limits set locked_until = now() + make_interval(mins => $2::int) where key = $1`, [key, LOGIN_LIMIT.lockMinutes])
}

export async function clearFailures(db: Db, key: string) {
  await db.query('delete from rate_limits where key = $1', [key])
}
