// Parent PIN reset by email. The PIN itself lives on the parent's device; the server only
// emails a one-time 6-digit code and checks it. Only a hash of the code is stored.
//   POST /api/pin-reset/send   { email, purpose: 'reset' | 'confirm' }  → { id }
//   POST /api/pin-reset/verify { id, code }                               → { ok: true }
//   GET  /api/pin-reset/status                                           → { configured }
import { randomInt } from 'node:crypto'
import type { Context } from 'hono'
import { body, fail, router, str } from '../http.js'
import { mailConfigured, sendMail } from '../mail.js'
import { newId, sha256 } from '../security.js'

export const pinReset = router()

const CODE_MINUTES = 15
const MAX_GUESSES = 5
const PER_EMAIL_PER_HOUR = 4
const PER_IP_PER_HOUR = 10
const EMAIL_GAP_SECONDS = 50

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const clientIp = (c: Context) =>
  (c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0] ?? 'local').trim().slice(0, 64)

pinReset.get('/status', (c) => c.json({ configured: mailConfigured() }))

pinReset.post('/send', async (c) => {
  const input = await body(c)
  const email = str(input.email, 254).toLowerCase()
  const purpose = input.purpose === 'confirm' ? 'confirm' : 'reset'
  if (!EMAIL_RE.test(email)) fail(400, 'That email address does not look right.')
  if (!mailConfigured()) fail(409, 'Email is not set up on the KIDSTube server yet.', { code: 'mail-not-configured' })

  const db = c.get('db')
  const emailHash = sha256(`pin-reset:${email}`)
  const ip = clientIp(c)
  await db.query(`delete from pin_reset_codes where created_at < now() - interval '1 day'`)
  const [counts] = await db.query<{ by_email: number; by_ip: number; recent: number }>(
    `select count(*) filter (where email_hash = $1)::int as by_email,
            count(*) filter (where ip = $2)::int as by_ip,
            count(*) filter (where email_hash = $1 and created_at > now() - make_interval(secs => $3::int))::int as recent
     from pin_reset_codes where created_at > now() - interval '1 hour'`,
    [emailHash, ip, EMAIL_GAP_SECONDS],
  )
  if (counts.recent > 0) fail(429, 'A code was just sent. Wait a minute before asking for another.')
  if (counts.by_email >= PER_EMAIL_PER_HOUR || counts.by_ip >= PER_IP_PER_HOUR) fail(429, 'Too many codes were asked for. Try again in an hour.')

  const id = newId('pr')
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await db.query(
    `insert into pin_reset_codes (id, email_hash, code_hash, ip, expires_at) values ($1, $2, $3, $4, now() + make_interval(mins => $5::int))`,
    [id, emailHash, sha256(`${id}:${code}`), ip, CODE_MINUTES],
  )

  const why = purpose === 'confirm' ? 'to confirm this email for KIDSTube PIN resets' : 'to reset the KIDSTube parent PIN'
  try {
    await sendMail({
      to: email,
      subject: `KIDSTube code: ${code}`,
      text: `Your KIDSTube code is ${code}\n\nEnter it in the app ${why}. It works for ${CODE_MINUTES} minutes.\n\nIf you did not ask for this, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#222"><p>Your KIDSTube code is</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:12px 0">${code}</p><p>Enter it in the app ${why}. It works for ${CODE_MINUTES} minutes.</p><p style="color:#777;font-size:13px">If you did not ask for this, you can ignore this email.</p></div>`,
    })
  } catch (err) {
    console.error('PIN reset email failed:', err)
    await db.query('delete from pin_reset_codes where id = $1', [id])
    return c.json({ error: 'The email could not be sent. Check the address, or try again later.' }, 502)
  }
  return c.json({ id, minutes: CODE_MINUTES })
})

pinReset.post('/verify', async (c) => {
  const input = await body(c)
  const id = str(input.id, 40)
  const code = str(input.code, 12).replace(/\D/g, '')
  const db = c.get('db')
  const [row] = await db.query<{ code_hash: string; attempts: number; expired: boolean; used: boolean }>(
    `select code_hash, attempts, expires_at < now() as expired, used_at is not null as used from pin_reset_codes where id = $1`,
    [id],
  )
  if (!row || row.used) fail(400, 'This code is no longer valid. Ask for a new one.')
  if (row.expired) fail(400, 'This code has expired. Ask for a new one.')
  if (row.attempts >= MAX_GUESSES) fail(429, 'Too many wrong codes. Ask for a new one.')
  if (code.length !== 6 || sha256(`${id}:${code}`) !== row.code_hash) {
    await db.query('update pin_reset_codes set attempts = attempts + 1 where id = $1', [id])
    const left = MAX_GUESSES - row.attempts - 1
    fail(400, left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Ask for a new one.')
  }
  await db.query('update pin_reset_codes set used_at = now() where id = $1', [id])
  return c.json({ ok: true })
})
