import { useState, type FormEvent } from 'react'
import { Delete, KeyRound, Lock, Mail } from 'lucide-react'
import { RECOVERY_QUESTIONS, checkEmailCode, maskEmail, pinMatches, recoveryEmail, recoveryMatches, recoveryQuestion, recoveryWait, saveRecovery, saveRecoveryEmail, savePin, sendEmailCode } from './parentPin'

// After 5 wrong tries the pad waits 30 seconds, so a child pressing buttons cannot guess it.
const LENGTH = 4
const TRIES = 5
const WAIT_MS = 30_000
let wrongTries = 0
let waitUntil = 0

const minutesLeft = (ms: number) => {
  const minutes = Math.ceil(ms / 60_000)
  return minutes >= 60 ? `${Math.ceil(minutes / 60)} hour${minutes > 60 ? 's' : ''}` : `${minutes} minute${minutes > 1 ? 's' : ''}`
}

/**
 * A number pad. "create" asks for a new PIN twice (and, the first time, a secret question);
 * "check" asks for the saved PIN, with "Forgot PIN?": the right answer to the secret question
 * lets the parent choose a new PIN. onDone gets reset=true when the PIN was replaced that way.
 */
export function PinPad({ mode, title, onDone, onCancel }: { mode: 'create' | 'check'; title: string; onDone: (result?: { reset: boolean }) => void; onCancel?: () => void }) {
  // check → (forgot) recover → newPin → question (if none yet) ; create → question (if none yet)
  const [step, setStep] = useState<'pin' | 'recover' | 'newPin' | 'question'>('pin')
  const [digits, setDigits] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [chosenPin, setChosenPin] = useState('')
  const [reset, setReset] = useState(false) // the forgotten PIN was replaced via the secret question
  const creating = mode === 'create' || step === 'newPin'

  const finishCreate = (pin: string) => {
    if (recoveryQuestion()) { savePin(pin); onDone({ reset }); return }
    // No secret question yet: ask for one before the PIN is saved.
    setChosenPin(pin)
    setStep('question')
  }

  const finish = (pin: string) => {
    if (!creating) {
      if (Date.now() < waitUntil) { setMessage('Too many tries. Wait a little and try again.'); return }
      if (pinMatches(pin)) { wrongTries = 0; onDone(); return }
      wrongTries++
      if (wrongTries >= TRIES) { wrongTries = 0; waitUntil = Date.now() + WAIT_MS; setMessage('Too many tries. Wait 30 seconds.') }
      else setMessage('That PIN is not right.')
      return
    }
    if (first === null) { setFirst(pin); setMessage(''); return }
    if (pin !== first) { setFirst(null); setMessage('The PINs were different. Start again.'); return }
    finishCreate(pin)
  }
  const press = (key: string) => {
    if (key === 'del') { setDigits((d) => d.slice(0, -1)); return }
    const next = (digits + key).slice(0, LENGTH)
    setMessage('')
    if (next.length === LENGTH) { setDigits(''); finish(next) } else setDigits(next)
  }

  if (step === 'recover') {
    return <RecoverForm onBack={() => { setStep('pin'); setMessage('') }} onPassed={() => { setReset(true); setStep('newPin'); setFirst(null); setDigits(''); setMessage('') }} />
  }
  if (step === 'question') {
    return (
      <QuestionForm
        intro={reset ? 'Now choose a secret question, in case the PIN is forgotten again.' : 'If you forget the PIN, the answer to this question lets you choose a new one. Pick something a child cannot guess.'}
        onCancel={onCancel}
        onSaved={() => { savePin(chosenPin); onDone({ reset }) }}
      />
    )
  }

  const heading = step === 'newPin' ? 'Choose a new PIN' : title
  const hint = !creating ? 'Enter the parent PIN' : first === null ? 'Choose a 4-digit parent PIN' : 'Enter the same PIN again'
  return (
    <div className="pin-pad" role="dialog" aria-label={heading} onClick={(e) => e.stopPropagation()}>
      <div className="pin-pad-head">
        <Lock />
        <h2>{heading}</h2>
        <p>{hint}</p>
        <div className="pin-dots" aria-label={`${digits.length} of ${LENGTH} digits`}>
          {Array.from({ length: LENGTH }, (_, i) => <span key={i} className={i < digits.length ? 'on' : ''} />)}
        </div>
        <p className="pin-message" role="alert">{message}</p>
        {!creating && <button className="pin-forgot" onClick={() => { setStep('recover'); setMessage('') }}>Forgot PIN?</button>}
      </div>
      <div className="pin-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => <button key={k} onClick={() => press(k)}>{k}</button>)}
        {onCancel ? <button className="pin-cancel" onClick={onCancel}>Cancel</button> : <span />}
        <button onClick={() => press('0')}>0</button>
        <button onClick={() => press('del')} aria-label="Delete"><Delete /></button>
      </div>
    </div>
  )
}

/** "Forgot PIN?": answer the secret question, or get a code by email, to choose a new PIN. */
function RecoverForm({ onBack, onPassed }: { onBack: () => void; onPassed: () => void }) {
  const question = recoveryQuestion()
  const email = recoveryEmail()
  const [useEmail, setUseEmail] = useState(!question && Boolean(email))
  const [answer, setAnswer] = useState('')
  const [message, setMessage] = useState(() => { const wait = recoveryWait(); return wait ? `Too many wrong answers. Try again in ${minutesLeft(wait)}.` : '' })
  const [checking, setChecking] = useState(false)

  if (useEmail && email) {
    return (
      <EmailCodeForm
        email={email}
        purpose="reset"
        title="Forgot the PIN?"
        intro={`We will email a 6-digit code to ${maskEmail(email)}. Enter it here to choose a new PIN.`}
        onPassed={onPassed}
        onBack={question ? () => setUseEmail(false) : onBack}
      />
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (checking || !answer.trim()) return
    const wait = recoveryWait()
    if (wait) { setMessage(`Too many wrong answers. Try again in ${minutesLeft(wait)}.`); return }
    setChecking(true)
    const ok = await recoveryMatches(answer)
    setChecking(false)
    if (ok) { onPassed(); return }
    setAnswer('')
    const after = recoveryWait()
    setMessage(after ? `That answer is not right. Try again in ${minutesLeft(after)}.` : 'That answer is not right.')
  }
  return (
    <div className="pin-pad" role="dialog" aria-label="Forgot PIN" onClick={(e) => e.stopPropagation()}>
      <form className="pin-form" onSubmit={submit}>
        <KeyRound />
        <h2>Forgot the PIN?</h2>
        {question ? (
          <>
            <p>Answer your secret question to choose a new PIN.</p>
            <label className="pin-question">{question}</label>
            <input value={answer} onChange={(e) => { setAnswer(e.target.value); setMessage('') }} placeholder="Your answer" autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus />
            <p className="pin-message" role="alert">{message}</p>
            <div className="pin-form-buttons">
              <button type="button" className="pin-secondary" onClick={onBack}>Back</button>
              <button type="submit" disabled={checking || !answer.trim()}>{checking ? 'Checking…' : 'Check answer'}</button>
            </div>
            {email && <button type="button" className="pin-forgot pin-alt" onClick={() => setUseEmail(true)}><Mail /> Email a code to {maskEmail(email)} instead</button>}
          </>
        ) : (
          <>
            <p>No secret question or recovery email was set on this device, so the PIN cannot be reset here.</p>
            <p className="pin-help">To start over, clear KIDSTube’s data: on Android, Settings › Apps › KIDSTube › Storage › Clear data (this also resets favourites and Parent Zone settings). If the screen is pinned, hold Back and Overview together to unpin first.</p>
            <div className="pin-form-buttons"><button type="button" onClick={onBack}>Back</button></div>
          </>
        )}
      </form>
    </div>
  )
}

/** Sends a 6-digit code to an email address and checks the code the parent types in. */
function EmailCodeForm({ email, purpose, title, intro, onPassed, onBack }: { email: string; purpose: 'reset' | 'confirm'; title: string; intro: string; onPassed: () => void; onBack: () => void }) {
  const [id, setId] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const sentNote = message.startsWith('Code sent')
  const send = async () => {
    if (busy) return
    setBusy(true); setMessage('')
    try { setId(await sendEmailCode(email, purpose)); setCode(''); setMessage('Code sent. Check your email (and the spam folder).') }
    catch (err) { setMessage((err as Error).message) }
    setBusy(false)
  }
  const check = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !id || code.length !== 6) return
    setBusy(true); setMessage('')
    try { await checkEmailCode(id, code); setBusy(false); onPassed(); return }
    catch (err) { setMessage((err as Error).message); setCode('') }
    setBusy(false)
  }
  return (
    <div className="pin-pad" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <form className="pin-form" onSubmit={check}>
        <Mail />
        <h2>{title}</h2>
        <p>{intro}</p>
        {id && <input className="pin-code" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setMessage('') }} placeholder="6-digit code" inputMode="numeric" autoComplete="one-time-code" autoFocus />}
        <p className={`pin-message${sentNote ? ' pin-ok' : ''}`} role="alert">{message}</p>
        <div className="pin-form-buttons">
          <button type="button" className="pin-secondary" onClick={onBack}>Back</button>
          {id
            ? <button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Check code'}</button>
            : <button type="button" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>}
        </div>
        {id && <button type="button" className="pin-forgot pin-alt" onClick={send} disabled={busy}>Send a new code</button>}
      </form>
    </div>
  )
}

/** Parent Zone: add, change or remove the recovery email. A code confirms the address first. */
export function EmailForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const current = recoveryEmail()
  const [email, setEmail] = useState(current ?? '')
  const [confirming, setConfirming] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  if (confirming) {
    return (
      <EmailCodeForm
        email={confirming}
        purpose="confirm"
        title="Confirm your email"
        intro={`Send a code to ${confirming} and enter it here, so we know the address is right.`}
        onPassed={() => { saveRecoveryEmail(confirming); onDone() }}
        onBack={() => setConfirming(null)}
      />
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const value = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) { setMessage('That email address does not look right.'); return }
    setConfirming(value)
  }
  return (
    <div className="pin-pad" role="dialog" aria-label="Recovery email" onClick={(e) => e.stopPropagation()}>
      <form className="pin-form" onSubmit={submit} noValidate>
        <Mail />
        <h2>Recovery email</h2>
        <p>If the PIN is forgotten, “Forgot PIN?” can send a code to this email to choose a new PIN. Use a parent’s email the child cannot open.</p>
        <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setMessage('') }} placeholder="parent@example.com" autoComplete="email" autoCapitalize="off" spellCheck={false} autoFocus />
        <p className="pin-message" role="alert">{message}</p>
        <div className="pin-form-buttons">
          <button type="button" className="pin-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit">Next</button>
        </div>
        {current && <button type="button" className="pin-forgot pin-alt" onClick={() => { saveRecoveryEmail(null); onDone() }}>Remove the recovery email</button>}
      </form>
    </div>
  )
}

/** Choosing (or changing) the secret question and its answer. */
export function QuestionForm({ intro, onSaved, onCancel }: { intro: string; onSaved: () => void; onCancel?: () => void }) {
  const [choice, setChoice] = useState(RECOVERY_QUESTIONS[0])
  const [ownQuestion, setOwnQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [again, setAgain] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const own = choice === 'own'
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const question = own ? ownQuestion.trim() : choice
    if (own && question.length < 8) { setMessage('Write a longer question.'); return }
    if (answer.trim().length < 3) { setMessage('The answer needs at least 3 letters.'); return }
    if (answer.trim().toLowerCase() !== again.trim().toLowerCase()) { setMessage('The two answers are different.'); return }
    setSaving(true)
    await saveRecovery(question, answer)
    setSaving(false)
    onSaved()
  }
  return (
    <div className="pin-pad" role="dialog" aria-label="Secret question" onClick={(e) => e.stopPropagation()}>
      <form className="pin-form" onSubmit={submit}>
        <KeyRound />
        <h2>Secret question</h2>
        <p>{intro}</p>
        <select value={choice} onChange={(e) => { setChoice(e.target.value); setMessage('') }}>
          {RECOVERY_QUESTIONS.map((q) => <option key={q} value={q}>{q}</option>)}
          <option value="own">Write my own question…</option>
        </select>
        {own && <input value={ownQuestion} onChange={(e) => { setOwnQuestion(e.target.value); setMessage('') }} placeholder="Your question" autoComplete="off" />}
        <input value={answer} onChange={(e) => { setAnswer(e.target.value); setMessage('') }} placeholder="Answer" autoComplete="off" autoCapitalize="off" spellCheck={false} />
        <input value={again} onChange={(e) => { setAgain(e.target.value); setMessage('') }} placeholder="Answer again" autoComplete="off" autoCapitalize="off" spellCheck={false} />
        <p className="pin-message" role="alert">{message}</p>
        <div className="pin-form-buttons">
          {onCancel && <button type="button" className="pin-secondary" onClick={onCancel}>Cancel</button>}
          <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  )
}
