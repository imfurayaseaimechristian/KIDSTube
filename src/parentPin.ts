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

