/**
 * The parent PIN that locks the screen while a child watches. It is kept on this device
 * only, never in plain text (a 4-digit PIN cannot be truly secret from someone holding the
 * device, so this only stops it being read straight out of storage).
 */
const PIN_KEY = 'kidstube:parentPin'
const hashPin = (pin: string) => {
  let h = 0x811c9dc5
  for (const ch of `kidstube-parent-pin:${pin}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return h.toString(16)
}
export const hasParentPin = () => {
  try { return Boolean(localStorage.getItem(PIN_KEY)) } catch { return false }
}
export const savePin = (pin: string) => { try { localStorage.setItem(PIN_KEY, hashPin(pin)) } catch { /* storage blocked */ } }
export const pinMatches = (pin: string) => { try { return localStorage.getItem(PIN_KEY) === hashPin(pin) } catch { return false } }


/**
 * The secret question that lets a parent who forgot the PIN choose a new one.
 * The answer is never stored: only a slow, salted hash of it (PBKDF2), so it cannot be read
 * out of storage. Answers are compared without case, accents or punctuation.
 * Wrong answers make the next try wait longer, and that wait survives reloading the page.
 */
const RECOVERY_KEY = 'kidstube:pinRecovery'
const RECOVERY_TRIES_KEY = 'kidstube:pinRecoveryTries'
const TRIES_BEFORE_WAIT = 3
const FIRST_WAIT_MS = 2 * 60_000

export const RECOVERY_QUESTIONS = [
  'What was the name of your first school?',
  'What is your mother’s maiden name?',
  'In which town or city was your father born?',
  'What was the name of your childhood best friend?',
  'What was the name of the street you grew up on?',
  'What was the make and model of your first car or motorbike?',
]

type Recovery = { question: string; salt: string; hash: string }
type Tries = { wrong: number; level: number; until: number }

const normalizeAnswer = (answer: string) =>
  answer.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const toHex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')

async function hashAnswer(answer: string, salt: string): Promise<string> {
  const text = normalizeAnswer(answer)
  if (globalThis.crypto?.subtle) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits'])
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150_000 }, key, 256)
    return 'p1:' + toHex(new Uint8Array(bits))
  }
  // Pages opened over plain http (not localhost) have no Web Crypto: a weaker, repeated hash.
  let h = 0x811c9dc5
  for (let round = 0; round < 2000; round++) for (const ch of `${salt}:${round}:${text}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  return 'f1:' + h.toString(16)
}

const readRecovery = (): Recovery | null => {
  try {
    const value = JSON.parse(localStorage.getItem(RECOVERY_KEY) ?? 'null')
    return value && typeof value.question === 'string' && typeof value.hash === 'string' ? value : null
  } catch { return null }
}

export const recoveryQuestion = () => readRecovery()?.question ?? null

export async function saveRecovery(question: string, answer: string) {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
  const hash = await hashAnswer(answer, salt)
  try { localStorage.setItem(RECOVERY_KEY, JSON.stringify({ question: question.trim(), salt, hash })) } catch { /* storage blocked */ }
}

const readTries = (): Tries => {
  try { return { wrong: 0, level: 0, until: 0, ...JSON.parse(localStorage.getItem(RECOVERY_TRIES_KEY) ?? '{}') } } catch { return { wrong: 0, level: 0, until: 0 } }
}
const writeTries = (tries: Tries) => { try { localStorage.setItem(RECOVERY_TRIES_KEY, JSON.stringify(tries)) } catch { /* storage blocked */ } }

/** Milliseconds to wait before the answer can be tried again (0: it can be tried now). */
export const recoveryWait = () => Math.max(0, readTries().until - Date.now())

/** Checks an answer. After 3 wrong answers it waits 2 minutes, then 4, 8, … (at most a day). */
export async function recoveryMatches(answer: string): Promise<boolean> {
  const saved = readRecovery()
  if (!saved || recoveryWait() > 0) return false
  if ((await hashAnswer(answer, saved.salt)) === saved.hash) { writeTries({ wrong: 0, level: 0, until: 0 }); return true }
  const tries = readTries()
  tries.wrong++
  if (tries.wrong >= TRIES_BEFORE_WAIT) {
    tries.until = Date.now() + Math.min(FIRST_WAIT_MS * 2 ** tries.level, 24 * 60 * 60_000)
    tries.level++
    tries.wrong = 0
  }
  writeTries(tries)
  return false
}


/**
 * The parent's recovery email. "Forgot PIN?" sends a 6-digit code to it (through the
 * KIDSTube server); the right code lets the parent choose a new PIN. The address can only
 * be saved after a code sent to it was entered, so a typo cannot lock the parent out.
 */
const EMAIL_KEY = 'kidstube:pinRecoveryEmail'

export const recoveryEmail = () => { try { return localStorage.getItem(EMAIL_KEY) } catch { return null } }
export const saveRecoveryEmail = (email: string | null) => {
  try { if (email) localStorage.setItem(EMAIL_KEY, email.trim().toLowerCase()); else localStorage.removeItem(EMAIL_KEY) } catch { /* storage blocked */ }
}

/** "parent@gmail.com" → "pa•••t@gmail.com" */
export const maskEmail = (email: string) => {
  const [name, domain] = email.split('@')
  if (!domain) return email
  return `${name.length <= 2 ? name[0] : name.slice(0, 2)}•••${name.length > 3 ? name.slice(-1) : ''}@${domain}`
}

async function postJson(path: string, data: unknown) {
  let res: Response
  try {
    res = await fetch(`/api/pin-reset/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
  } catch {
    throw new Error('No internet connection. Check it and try again.')
  }
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(typeof json.error === 'string' ? json.error : 'Something went wrong. Try again.')
  return json
}

/** Emails a code; returns the id needed to check it. Throws an Error with a message to show. */
export const sendEmailCode = async (email: string, purpose: 'reset' | 'confirm'): Promise<string> =>
  (await postJson('send', { email, purpose })).id

/** Resolves when the code is right; throws an Error with a message to show otherwise. */
export const checkEmailCode = async (id: string, code: string) => { await postJson('verify', { id, code }) }
