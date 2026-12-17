import { useState } from 'react'
import { Delete, Lock } from 'lucide-react'
import { pinMatches, savePin } from './parentPin'

// After 5 wrong tries the pad waits 30 seconds, so a child pressing buttons cannot guess it.
const LENGTH = 4
const TRIES = 5
const WAIT_MS = 30_000
let wrongTries = 0
let waitUntil = 0

/**
 * A number pad. "create" asks for a new PIN twice; "check" asks for the saved one.
 */
export function PinPad({ mode, title, onDone, onCancel }: { mode: 'create' | 'check'; title: string; onDone: () => void; onCancel?: () => void }) {
  const [digits, setDigits] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const hint = mode === 'check' ? 'Enter the parent PIN' : first === null ? 'Choose a 4-digit parent PIN' : 'Enter the same PIN again'
  const finish = (pin: string) => {
    if (mode === 'check') {
      if (Date.now() < waitUntil) { setMessage('Too many tries. Wait a little and try again.'); return }
      if (pinMatches(pin)) { wrongTries = 0; onDone(); return }
      wrongTries++
      if (wrongTries >= TRIES) { wrongTries = 0; waitUntil = Date.now() + WAIT_MS; setMessage('Too many tries. Wait 30 seconds.') }
      else setMessage('That PIN is not right.')
      return
    }
    if (first === null) { setFirst(pin); setMessage(''); return }
    if (pin !== first) { setFirst(null); setMessage('The PINs were different. Start again.'); return }
    savePin(pin)
    onDone()
  }
  const press = (key: string) => {
    if (key === 'del') { setDigits((d) => d.slice(0, -1)); return }
    const next = (digits + key).slice(0, LENGTH)
    setMessage('')
    if (next.length === LENGTH) { setDigits(''); finish(next) } else setDigits(next)
  }
  return (
    <div className="pin-pad" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <div className="pin-pad-head">
        <Lock />
        <h2>{title}</h2>
        <p>{hint}</p>
        <div className="pin-dots" aria-label={`${digits.length} of ${LENGTH} digits`}>
          {Array.from({ length: LENGTH }, (_, i) => <span key={i} className={i < digits.length ? 'on' : ''} />)}
        </div>
        <p className="pin-message" role="alert">{message}</p>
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
