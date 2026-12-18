import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react'
import { Lock, LockOpen, Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'

/**
 * KIDSTube's own video player around YouTube's IFrame Player API.
 * YouTube's controls, title, logo, "More videos" and end suggestions are kept out of sight:
 * the player has no controls of its own, the iframe is taller than the visible box so its top
 * and bottom strips are cut off, and a transparent cover catches every tap, so nothing inside
 * YouTube can be opened. Our own bar (play, seek, sound, lock, full screen) sits on the video.
 * The same player is reused from one video to the next, so the next video starts at once
 * (also in full screen, which is how the parent lock plays one video after another).
 */

type YTPlayer = {
  playVideo(): void
  pauseVideo(): void
  stopVideo(): void
  loadVideoById(id: string): void
  mute(): void
  unMute(): void
  isMuted(): boolean
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  destroy(): void
}
type YTNamespace = { Player: new (el: HTMLElement, options: object) => YTPlayer }
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

const ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3
const HIDE_CONTROLS_AFTER = 3000
const EMBED_HOST = 'https://www.youtube-nocookie.com'

let api: Promise<YTNamespace> | null = null
/** Loads YouTube's player script once. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (api) return api
  api = new Promise<YTNamespace>((resolve, reject) => {
    if (window.YT?.Player) { resolve(window.YT); return }
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { previous?.(); if (window.YT) resolve(window.YT) }
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    script.onerror = () => { api = null; script.remove(); reject(new Error('YouTube player script did not load')) }
    document.head.appendChild(script)
  })
  return api
}

/**
 * A running YouTube player. Starting one takes about two seconds, so KIDSTube starts one when
 * the app opens and keeps it: it waits off screen and is moved into the watch page, without
 * reloading, each time a video is opened (Element.moveBefore). Browsers that cannot move a
 * frame without reloading it get a new player for each watch page instead.
 */
type Player = {
  wrap: HTMLDivElement
  player: YTPlayer
  on: { state?: (state: number) => void; error?: () => void }
}
type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void }
const canKeepPlayer = typeof (Element.prototype as Movable).moveBefore === 'function'

function createPlayer(YT: YTNamespace, parent: HTMLElement): Promise<Player> {
  return new Promise((resolve) => {
    const wrap = document.createElement('div')
    wrap.className = 'yt-wrap'
    const target = document.createElement('div')
    wrap.appendChild(target)
    parent.appendChild(wrap)
    const p = { wrap, on: {} } as Player
    p.player = new YT.Player(target, {
      host: EMBED_HOST,
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3,
        modestbranding: 1, playsinline: 1, cc_load_policy: 0, origin: window.location.origin,
      },
      events: {
        onReady: () => resolve(p),
        onStateChange: (e: { data: number }) => p.on.state?.(e.data),
        onError: () => p.on.error?.(),
      },
    })
  })
}

let parking: HTMLDivElement | null = null
function parkingSpot() {
  if (!parking) {
    parking = document.createElement('div')
    parking.setAttribute('aria-hidden', 'true')
    parking.style.cssText = 'position:fixed;left:-10000px;top:0;width:640px;height:360px;overflow:hidden;pointer-events:none'
    document.body.appendChild(parking)
  }
  return parking
}
function moveInto(parent: HTMLElement, el: HTMLElement) {
  if (el.parentNode === parent) return
  try { (parent as Movable).moveBefore!(el, null) } catch { parent.appendChild(el) }
}

let kept: Promise<Player> | null = null
function keptPlayer(): Promise<Player> {
  // A player whose frame was ever taken out of the page has reloaded and lost YouTube's link: start again.
  if (kept) kept = kept.then((p) => (p.wrap.isConnected ? p : (p.player.destroy(), Promise.reject(new Error('player lost')))))
    .catch(() => loadYouTubeApi().then((YT) => createPlayer(YT, parkingSpot())))
  if (!kept) {
    kept = loadYouTubeApi().then((YT) => createPlayer(YT, parkingSpot()))
    kept.catch(() => { kept = null })
  }
  return kept
}

let warmed = false
/** Gets YouTube's player ready while the child is still choosing, so the first video starts at once. */
export function warmUpYouTube(videoId: string) {
  if (warmed || !videoId) return
  warmed = true
  if (canKeepPlayer) { keptPlayer().catch(() => {}); return }
  // No moving frames here: at least put YouTube's player files in the browser cache.
  loadYouTubeApi().catch(() => {})
  const frame = document.createElement('iframe')
  frame.src = `${EMBED_HOST}/embed/${videoId}?autoplay=0&controls=0&mute=1`
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;pointer-events:none;border:0'
  document.body.appendChild(frame)
  window.setTimeout(() => frame.remove(), 20000)
}

export type YouTubePlayerHandle = { replay(): void; pause(): void }

type PlayState = 'loading' | 'playing' | 'paused' | 'ended'

const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60), sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export function YouTubePlayer(props: {
  ref?: Ref<YouTubePlayerHandle>
  videoId: string
  title: string
  poster: string
  isFull: boolean
  locked: boolean
  onToggleFull: () => void
  onLock: () => void
  onUnlock: () => void
  onPlaying: () => void
  onPaused: () => void
  onEnded: () => void
  onError: () => void
}) {
  const { ref, videoId, title, poster, isFull, locked } = props
  const events = useRef(props)
  useEffect(() => { events.current = props })

  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const currentId = useRef(videoId)
  // The state belongs to one video: a newly opened video always starts as "loading".
  const [view, setView] = useState<{ id: string; state: PlayState }>({ id: videoId, state: 'loading' })
  const state: PlayState = view.id === videoId ? view.state : 'loading'
  const setState = (next: PlayState) => setView({ id: currentId.current, state: next })
  const [buffering, setBuffering] = useState(false)
  const [muted, setMuted] = useState(false)
  const [time, setTime] = useState({ at: 0, length: 0 })
  const [controls, setControls] = useState(true)
  const [failed, setFailed] = useState(false)
  const hideTimer = useRef(0)
  const barShown = useRef(true)
  const autoplayTimer = useRef(0)

  // Each video ends once, whether YouTube says so or our check below notices it first.
  const endedFor = useRef<string | null>(null)
  const finish = () => {
    if (endedFor.current === currentId.current) return
    endedFor.current = currentId.current
    setState('ended')
    events.current.onEnded()
  }

  // If the browser does not let the video start with sound, start it muted (with a "sound" button).
  const checkAutoplay = () => {
    window.clearTimeout(autoplayTimer.current)
    autoplayTimer.current = window.setTimeout(() => {
      const p = player.current
      if (!p) return
      const s = p.getPlayerState()
      if (s !== PLAYING && s !== BUFFERING && s !== ENDED && s !== PAUSED) { p.mute(); setMuted(true); p.playVideo() }
    }, 1500)
  }

  const start = (id: string) => {
    const p = player.current
    if (!p) return
    endedFor.current = null
    setTime({ at: 0, length: 0 })
    p.loadVideoById(id)
    checkAutoplay()
  }

  // Take the kept player (or make one), and play the video in it. A layout effect, so that on
  // leaving, the player is moved out while the page is still there (a frame moved after
  // being taken out of the page would reload).
  useLayoutEffect(() => {
    let cancelled = false
    let mine: Player | null = null
    const get = canKeepPlayer
      ? keptPlayer()
      : loadYouTubeApi().then((YT) => createPlayer(YT, host.current!))
    get.then((p) => {
      if (cancelled) { if (!canKeepPlayer) p.player.destroy(); return }
      mine = p
      if (canKeepPlayer) moveInto(host.current!, p.wrap)
      p.on = {
        state: (s) => {
          if (s === BUFFERING) { setBuffering(true); return }
          setBuffering(false)
          if (s === PLAYING) {
            setState('playing')
            setMuted(p.player.isMuted())
            events.current.onPlaying()
          } else if (s === PAUSED) {
            setState('paused')
            events.current.onPaused()
          } else if (s === ENDED) {
            finish()
          }
        },
        error: () => events.current.onError(),
      }
      player.current = p.player
      start(currentId.current)
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      window.clearTimeout(autoplayTimer.current)
      player.current = null
      if (!mine) return
      mine.on = {}
      if (canKeepPlayer) {
        // Stop it and send it back to wait for the next video.
        try { mine.player.stopVideo() } catch { /* not ready */ }
        moveInto(parkingSpot(), mine.wrap)
      } else {
        try { mine.player.destroy() } catch { /* already gone */ }
        mine.wrap.remove()
      }
    }
  }, [])

  // A new video: load it straight into the running player.
  useEffect(() => {
    if (currentId.current === videoId) return
    currentId.current = videoId
    start(videoId)
  }, [videoId])

  // Progress for the seek bar. YouTube often stops a second or two before the length it
  // reports and only says "ended" many seconds later: stuck that close to the end counts as the end.
  useEffect(() => {
    if (state !== 'playing') return
    let last = -1, stuckSince = 0
    const tick = () => {
      const p = player.current
      if (!p) return
      const at = p.getCurrentTime(), length = p.getDuration()
      if (barShown.current) setTime({ at, length }) // nothing to redraw while the bar is hidden
      const now = Date.now()
      if (at !== last) { last = at; stuckSince = now; return }
      if (length > 0 && at >= length - 3 && now - stuckSince >= 2000) { p.pauseVideo(); finish() }
    }
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [state])

  // The bar fades out while the video plays and comes back on a tap.
  const showControls = () => {
    setControls(true)
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setControls(false), HIDE_CONTROLS_AFTER)
  }
  useEffect(() => {
    if (state === 'playing') showControls()
    else { window.clearTimeout(hideTimer.current); setControls(true) }
    return () => window.clearTimeout(hideTimer.current)
  }, [state])

  const play = () => { const p = player.current; if (!p) return; if (state === 'ended') { endedFor.current = null; p.seekTo(0, true) } p.playVideo() }
  const pause = () => player.current?.pauseVideo()
  const toggle = () => (state === 'playing' ? pause() : play())
  const toggleSound = () => {
    const p = player.current
    if (!p) return
    if (p.isMuted()) { p.unMute(); setMuted(false) } else { p.mute(); setMuted(true) }
    showControls()
  }
  const seek = (seconds: number) => { player.current?.seekTo(seconds, true); setTime((t) => ({ ...t, at: seconds })); showControls() }
  const tapVideo = () => {
    if (state === 'playing' && !controls) { showControls(); return }
    toggle()
  }

  useImperativeHandle(ref, () => ({
    replay: () => { const p = player.current; if (p) { endedFor.current = null; p.seekTo(0, true); p.playVideo() } },
    pause,
  }))

  const barVisible = controls || state !== 'playing'
  useEffect(() => { barShown.current = barVisible })
  const lockButton = locked
    ? <button className="yt-lock locked" onClick={props.onUnlock} aria-label="Unlock (parent PIN)"><Lock /></button>
    : <button className="yt-lock" onClick={props.onLock} aria-label="Parent lock"><LockOpen /></button>
  const fullButton = !locked && (
    <button onClick={props.onToggleFull} aria-label={isFull ? 'Exit full screen' : 'Full screen'}>
      {isFull ? <Minimize2 /> : <Maximize2 />}
    </button>
  )

  if (failed) {
    // YouTube's player script could not load: fall back to the plain embedded player.
    return (
      <div className="kt-player">
        <div className="yt-stage plain">
          <iframe src={`${EMBED_HOST}/embed/${videoId}?autoplay=1&rel=0&iv_load_policy=3&playsinline=1&fs=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture" />
        </div>
        <div className="yt-bar slim">{lockButton}{fullButton}</div>
      </div>
    )
  }

  return (
    <div className={`kt-player ${state}${barVisible ? ' controls-on' : ''}`}>
      <div ref={host} className="yt-stage" />
      {state === 'loading' && (
        <div className="yt-poster" aria-hidden>
          {poster && <img src={poster} alt="" />}
          <span className="yt-spinner" />
        </div>
      )}
      {state !== 'loading' && buffering && <span className="yt-spinner floating" aria-hidden />}
      <button className="yt-cover" onClick={tapVideo} aria-label={state === 'playing' ? 'Pause' : 'Play'} />
      {state !== 'loading' && !buffering && barVisible && (
        <button className="yt-center" onClick={toggle} aria-label={state === 'playing' ? 'Pause' : 'Play'}>
          {state === 'playing' ? <Pause fill="currentColor" /> : state === 'ended' ? <RotateCcw /> : <Play fill="currentColor" />}
        </button>
      )}
      {muted && state === 'playing' && (
        <button className="yt-sound" onClick={toggleSound}><VolumeX /> Tap for sound</button>
      )}
      <div className={`yt-bar${barVisible ? '' : ' hidden'}`} onClick={showControls}>
        <button onClick={toggle} aria-label={state === 'playing' ? 'Pause' : 'Play'}>
          {state === 'playing' ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <span className="yt-time">{clock(time.at)}</span>
        <input
          className="yt-seek"
          type="range"
          min={0}
          max={Math.max(1, Math.floor(time.length))}
          step={1}
          value={Math.floor(time.at)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Position in the video"
          style={{ '--progress': `${time.length ? (time.at / time.length) * 100 : 0}%` } as CSSProperties}
        />
        <span className="yt-time">{clock(time.length)}</span>
        <button onClick={toggleSound} aria-label={muted ? 'Sound on' : 'Sound off'}>{muted ? <VolumeX /> : <Volume2 />}</button>
        {lockButton}
        {fullButton}
      </div>
    </div>
  )
}
