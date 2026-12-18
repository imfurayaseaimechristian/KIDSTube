import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Compass, Heart, History,
  Home, Maximize2, Menu, Play, Search,
  ShieldCheck, Sparkles, UserRound, X, Lock, Minimize2,
  Telescope, Clapperboard, ChevronUp, ChevronDown, Volume2, VolumeX
} from 'lucide-react'
import { EmailForm, PinPad, QuestionForm } from './ScreenLock'
import { hasParentPin, maskEmail, recoveryEmail, recoveryQuestion } from './parentPin'
import { CATEGORY_MERGES, SEED_CATALOG, SOURCE_LABELS, mergedInStep, VERTICAL_SOURCES, parseVideoLink, playerUrl, thumbnailUrl, type Age, type Catalog, type CatalogItem, type HomeRow, type Source } from '../shared/catalog'
import { CATEGORY_STYLE_DEFAULTS, FEATURED_CATEGORY_DEFAULTS, FONTS, normalizeSite, type CategoryInfo, type HomeSection, type NavTarget, type SiteSettings } from '../shared/site'
import { ICONS } from './icons'
import { YouTubePlayer, warmUpYouTube, type YouTubePlayerHandle } from './YouTubePlayer'

type Short = { id:string; title:string; channel:string; category:string; age:Age; source:Source; externalId:string; thumbnail:string }
type Video = { id:string; dbId?:string; title:string; channel:string; duration:string; category:string; age:Age; thumbnail:string; description:string; source?:Source; externalId?:string; via?:string; custom?:boolean; homeRows?:HomeRow[] }

type SharedState = {
  site:SiteSettings
  categoryInfo:CategoryInfo[]
  videos:Video[]
  shorts:Short[]
  categories:string[]
  addCustomVideo:(video:Video)=>void
  removeCustomVideo:(id:string)=>void
  selected: Video|null
  setSelected: (video:Video|null)=>void
  activeNav:string
  setActiveNav:(value:string)=>void
  activeCategory:string
  setActiveCategory:(value:string)=>void
  age:Age|'All'
  setAge:(value:Age|'All')=>void
  search:string
  setSearch:(value:string)=>void
  favorites:string[]
  toggleFavorite:(id:string)=>void
  history:string[]
  addHistory:(id:string)=>void
  parentZone:boolean
  setParentZone:(value:boolean)=>void
  playback:'playing'|'paused'
  setPlayback:(value:'playing'|'paused')=>void
  playbackPosition:number
  setPlaybackPosition:(value:number)=>void
  completed:boolean
  setCompleted:(value:boolean)=>void
  parentAge:string
  setParentAge:(value:string)=>void
  parentMinutes:number
  setParentMinutes:(value:number)=>void
  watchedToday:number
  addWatchTime:(seconds:number)=>void
  addBonusMinutes:(minutes:number)=>void
  bonusMinutes:number
  kidsLock:boolean
  setKidsLock:(value:boolean)=>void
  /** A parent locked the screen on a video: only the parent PIN unlocks it. */
  screenLocked:boolean
  setScreenLocked:(value:boolean)=>void
  allowedCategories:string[]
  toggleAllowedCategory:(category:string)=>void
  approvedVideos:string[]
  toggleApprovedVideo:(id:string)=>void
  searchAllowed:boolean
  setSearchAllowed:(value:boolean)=>void
  ageRestriction:'All'|'3-5'|'6-8'|'9-12'
  setAgeRestriction:(value:'All'|'3-5'|'6-8'|'9-12')=>void
}

const SharedContext = createContext<SharedState|null>(null)
function useShared(){ const context=useContext(SharedContext); if(!context) throw new Error('Shared KIDSTUBE state is unavailable'); return context }

// The catalog (videos, shorts, categories) comes from the KIDSTube API, which reads it from
// PostgreSQL and is managed in the CMS at /cms. shared/catalog.ts holds an offline copy.
type AppCatalog = { categories:string[]; categoryInfo:CategoryInfo[]; videos:Video[]; shorts:Short[]; site:SiteSettings }
type ApiCatalog = Catalog & { categoryInfo?:CategoryInfo[]; site?:unknown }
// App-side ids: YouTube ids stay bare (so saved favourites keep working), others get a prefix.
const appId=(source:Source,externalId:string)=>source==='youtube'?externalId:source==='instagram'?`ig-${externalId}`:`${source}-${externalId}`
const externalIdOf=(video:Video)=>video.externalId??video.id.replace(/^ig-/,'')
const sourceOf=(video:{source?:Source})=>video.source??'youtube'
function toVideo(item:CatalogItem):Video{
  return {id:appId(item.source,item.externalId),dbId:item.id,externalId:item.externalId,title:item.title,channel:item.channel,duration:item.duration||(VERTICAL_SOURCES.includes(item.source)?'Reel':''),category:item.category,age:item.age,thumbnail:item.thumbnail,description:item.description,source:item.source,via:item.via??undefined,homeRows:item.homeRows}
}
// Category looks used before the API answers (same as the database's starting values).
const defaultCategoryInfo=(names:string[]):CategoryInfo[]=>names.map(name=>({name,icon:CATEGORY_STYLE_DEFAULTS[name]?.icon??'Sparkles',color:CATEGORY_STYLE_DEFAULTS[name]?.color??'#e4dcff',featured:FEATURED_CATEGORY_DEFAULTS.includes(name)}))
function toAppCatalog(catalog:ApiCatalog):AppCatalog{
  // Shorts and reels from every platform go to the Shorts feed; everything else to the video player.
  return {
    categories:catalog.categories,
    categoryInfo:catalog.categoryInfo??defaultCategoryInfo(catalog.categories),
    videos:catalog.videos.map(toVideo),
    shorts:catalog.shorts.map(v=>({id:appId(v.source,v.externalId),externalId:v.externalId,source:v.source,thumbnail:v.thumbnail,title:v.title,channel:v.channel,category:v.category,age:v.age})),
    site:normalizeSite(catalog.site),
  }
}
const OFFLINE_CATALOG=toAppCatalog(SEED_CATALOG)
/** A catalog saved by an older version may lack newer fields. */
function fromCache(raw:string):AppCatalog{
  const cached=JSON.parse(raw) as Partial<AppCatalog>
  if(!Array.isArray(cached.videos)||!Array.isArray(cached.shorts)||!Array.isArray(cached.categories)) return OFFLINE_CATALOG
  return {...OFFLINE_CATALOG,...cached,categoryInfo:cached.categoryInfo??defaultCategoryInfo(cached.categories),site:normalizeSite(cached.site)} as AppCatalog
}

/** Puts the CMS's colours, font, roundness, custom CSS, tab title and icon on the page. */
function applySite(site:SiteSettings){
  const t=site.theme, root=document.documentElement
  const vars:Record<string,string>={primary:t.primary,secondary:t.secondary,accent:t.accent,text:t.text,bg:t.background,surface:t.surface,round:String(t.roundness),font:`'${t.font}', 'Nunito', system-ui, sans-serif`}
  for(const [k,v] of Object.entries(vars)) root.style.setProperty(`--kt-${k}`,v)
  // dark surfaces need light lines and greys
  const hex=t.surface.slice(1), lum=(0.299*parseInt(hex.slice(0,2),16)+0.587*parseInt(hex.slice(2,4),16)+0.114*parseInt(hex.slice(4,6),16))/255
  root.classList.toggle('kt-dark',lum<0.5)
  let font=document.getElementById('kt-font') as HTMLLinkElement|null
  if(t.font!=='Nunito'&&FONTS[t.font]){
    if(!font){font=document.createElement('link');font.id='kt-font';font.rel='stylesheet';document.head.appendChild(font)}
    const href=`https://fonts.googleapis.com/css2?family=${t.font.replace(/ /g,'+')}:wght@${FONTS[t.font]}&display=swap`
    if(font.href!==href) font.href=href
  }else font?.remove()
  let css=document.getElementById('kt-custom-css') as HTMLStyleElement|null
  if(!css){css=document.createElement('style');css.id='kt-custom-css';document.head.appendChild(css)}
  css.textContent=t.customCss // textContent: the CSS can never become HTML
  document.title=site.brand.pageTitle
  const icon=document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if(icon){const href=site.brand.faviconUrl||'/favicon.svg';if(icon.getAttribute('href')!==href){icon.removeAttribute('type');icon.href=href}}
}

const shortThumb=(id:string)=>`https://i.ytimg.com/vi/${id}/oardefault.jpg`

// Mix topics so scrolling moves from one subject to the next (maths, science, music...).
function interleaveByCategory(items:Short[]){
  const groups=new Map<string,Short[]>()
  for(const item of items){const g=groups.get(item.category)??[];g.push(item);groups.set(item.category,g)}
  const queues=[...groups.values()], out:Short[]=[]
  while(queues.some(q=>q.length)) for(const q of queues){const next=q.shift();if(next) out.push(next)}
  return out
}

function ShortThumb({short}:{short:Short}){
  if(short.source!=='youtube') return short.thumbnail?<FallbackImg src={short.thumbnail} title={short.title} category={short.category} lazy/>:<img src={createThumbnailFallback(short.category,short.title)} alt={short.title}/>
  return <YouTubeShortThumb short={short}/>
}
function YouTubeShortThumb({short}:{short:Short}){
  const [src,setSrc]=useState(shortThumb(short.externalId))
  const fallback=()=>setSrc(`https://i.ytimg.com/vi/${short.externalId}/hqdefault.jpg`)
  // a missing vertical thumbnail comes back as a 120x90 grey placeholder, not an error
  return <img src={src} alt={short.title} loading="lazy" onError={fallback} onLoad={e=>{if(e.currentTarget.naturalWidth<=120&&src.includes('oardefault')) fallback()}}/>
}

/**
 * A YouTube short that starts by itself. Browsers only allow videos to start on their own
 * when muted, so it starts muted and the sound is switched on straight after, when the
 * browser allows it. If the browser stops it for having sound, it carries on muted and
 * the sound button turns sound on with one tap.
 */
function YouTubeShortPlayer({short,soundOn,setSoundOn}:{short:Short;soundOn:boolean;setSoundOn:(on:boolean)=>void}){
  const frame=useRef<HTMLIFrameElement>(null)
  const soundRef=useRef(soundOn)
  const unmutedAt=useRef(0)
  const send=useCallback((func:string,args:unknown[]=[])=>frame.current?.contentWindow?.postMessage(JSON.stringify({event:'command',func,args}),'*'),[])
  const unmute=useCallback(()=>{unmutedAt.current=Date.now();send('unMute');send('setVolume',[100])},[send])
  useEffect(()=>{soundRef.current=soundOn},[soundOn])
  useEffect(()=>{
    let started=false
    const receive=(event:MessageEvent)=>{
      if(event.source!==frame.current?.contentWindow) return
      let data:any=event.data
      if(typeof data==='string'){try{data=JSON.parse(data)}catch{return}}
      if(data?.event==='onReady') send('playVideo')
      // YouTube reports the state either as an event or inside its regular info updates.
      const state=data?.event==='onStateChange'?data.info:data?.event==='infoDelivery'?data.info?.playerState:undefined
      if(typeof state!=='number') return
      if(state===1&&!started){started=true;if(soundRef.current) unmute()}
      // Paused right after the sound came on: the browser does not allow sound yet.
      if(state===2&&Date.now()-unmutedAt.current<1500){unmutedAt.current=0;send('mute');send('playVideo');setSoundOn(false)}
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[short.id,send,unmute,setSoundOn])
  const hello=()=>{
    const w=frame.current?.contentWindow
    w?.postMessage(JSON.stringify({event:'listening',id:short.id}),'*')
    w?.postMessage(JSON.stringify({event:'command',func:'addEventListener',args:['onStateChange']}),'*')
    send('playVideo')
  }
  const toggleSound=()=>{
    if(soundOn){send('mute');setSoundOn(false)}
    else{unmutedAt.current=0;send('unMute');send('setVolume',[100]);send('playVideo');setSoundOn(true)}
  }
  const origin=encodeURIComponent(window.location.origin)
  return <>
    <iframe ref={frame} onLoad={hello} src={`https://www.youtube.com/embed/${short.externalId}?autoplay=1&mute=1&enablejsapi=1&origin=${origin}&loop=1&playlist=${short.externalId}&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3`} title={short.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>
    <button className={`short-sound${soundOn?'':' off'}`} onClick={toggleSound} aria-label={soundOn?'Turn sound off':'Turn sound on'}>{soundOn?<Volume2/>:<VolumeX/>}{!soundOn&&<span>Tap for sound</span>}</button>
  </>
}

/** The feed again in a different order, without the same short twice in a row across the join. */
function reshuffle<T extends {id:string}>(feed:T[],round:number,previous:T|undefined){
  if(feed.length<2) return feed
  const list=[...feed]
  let seed=round*2654435761%4294967296||1
  const random=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}
  for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
  if(previous&&list[0].id===previous.id) list.push(list.shift()!)
  return list
}

/**
 * Counts watching time while the screen is visible. It is saved every 10 seconds (and when
 * counting stops), not every second: saving re-draws the whole app, and on Android the video
 * player shares the page's thread, so less work here means smoother videos.
 */
function countWatchTime(addWatchTime:(seconds:number)=>void){
  let pending=0
  const flush=()=>{if(pending){addWatchTime(pending);pending=0}}
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible') pending++;if(pending>=10) flush()},1000)
  return ()=>{window.clearInterval(timer);flush()}
}

/** The first `count` items of a list that never ends: the list, then again in a new order each round. */
function endless<T extends {id:string}>(items:T[],count:number):T[]{
  const out:T[]=[]
  for(let round=0;out.length<count&&items.length;round++) out.push(...(round===0?items:reshuffle(items,round,out[out.length-1])))
  return out.slice(0,count)
}

/** How long the short plays before the buttons and titles get out of the way. */
const SHORTS_CALM_AFTER=3000

function ShortsView({device,startId,onCalm}:{device:'desktop'|'tablet'|'mobile';startId:string|null;onCalm?:(calm:boolean)=>void}){
  const shared=useShared()
  const {addWatchTime}=shared
  const allowed=shared.shorts.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction)&&(shared.age==='All'||v.age===shared.age))
  const allowedKey=allowed.map(v=>v.id).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feed=useMemo(()=>interleaveByCategory(allowed),[allowedKey])
  // The feed never ends: when the child gets near the end, the shorts come again in a new order.
  const [rounds,setRounds]=useState(1)
  const items=useMemo(()=>{
    const out:{short:Short;key:string}[]=feed.map(short=>({short,key:short.id}))
    for(let round=1;round<rounds;round++) for(const short of reshuffle(feed,round,out[out.length-1]?.short)) out.push({short,key:`${short.id}~${round}`})
    return out
  },[feed,rounds])
  const [active,setActive]=useState(()=>Math.max(0,feed.findIndex(v=>v.id===startId)))
  const feedRef=useRef<HTMLDivElement>(null)
  const [trayOpen,setTrayOpen]=useState(true)
  // Sound stays as the child left it while scrolling from short to short.
  const [soundOn,setSoundOn]=useState(true)
  // "Calm": everything on top of the video is hidden. It stays that way while scrolling, until a tap.
  const [calm,setCalm]=useState(false)
  const calmTimer=useRef(0)
  const wake=useCallback(()=>{
    setCalm(false)
    window.clearTimeout(calmTimer.current)
    calmTimer.current=window.setTimeout(()=>setCalm(true),SHORTS_CALM_AFTER)
  },[])
  useEffect(()=>{
    calmTimer.current=window.setTimeout(()=>setCalm(true),SHORTS_CALM_AFTER)
    return ()=>window.clearTimeout(calmTimer.current)
  },[])
  useEffect(()=>{onCalm?.(calm)},[calm,onCalm])
  useEffect(()=>()=>onCalm?.(false),[onCalm])
  const jumpTo=useRef<string|null>(null)
  const current=items[Math.min(active,items.length-1)]?.short
  const timeUp=shared.watchedToday>=(shared.parentMinutes+shared.bonusMinutes)*60

  const goTo=useCallback((index:number,smooth=true)=>{
    const slide=feedRef.current?.children[index] as HTMLElement|undefined
    slide?.scrollIntoView({behavior:smooth?'smooth':'auto',block:'start'})
  },[])
  // open on the short that was tapped
  useEffect(()=>{goTo(Math.max(0,feed.findIndex(v=>v.id===startId)),false)},[startId,feed,goTo])
  // a related short picked from the tray: play the next copy of it further down the feed
  const playNext=(id:string)=>{
    const index=items.findIndex((item,i)=>i>active&&item.short.id===id)
    if(index>=0) goTo(index,index-active===1)
    else{jumpTo.current=id;setRounds(r=>r+1)}
  }
  useEffect(()=>{
    if(!jumpTo.current) return
    const index=items.findIndex((item,i)=>i>active&&item.short.id===jumpTo.current)
    if(index>=0){jumpTo.current=null;goTo(index,false)}
  },[items,active,goTo])
  // whichever slide fills most of the screen is the one playing
  useEffect(()=>{
    const root=feedRef.current
    if(!root) return
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting&&entry.intersectionRatio>=0.6){
        const index=Number((entry.target as HTMLElement).dataset.index)
        setActive(index)
        // load more shorts before the child reaches the last one
        if(index>=root.children.length-3) setRounds(r=>r+1)
      }
    },{root,threshold:[0.6]})
    Array.from(root.children).forEach(child=>observer.observe(child))
    return ()=>observer.disconnect()
  },[items.length])
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='ArrowDown'){e.preventDefault();goTo(Math.min(active+1,items.length-1))}
      if(e.key==='ArrowUp'){e.preventDefault();goTo(Math.max(active-1,0))}
    }
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[active,items.length,goTo])
  // Shorts loop on their own, so time counts while the Shorts screen is open and visible.
  useEffect(()=>{
    if(timeUp) return
    return countWatchTime(addWatchTime)
  },[timeUp,addWatchTime])

  if(!current) return <div className="shorts-view empty"><Clapperboard/><h2>{shared.site.texts.shortsEmpty}</h2><p>Ask a parent to allow more categories or ages.</p></div>
  // Same subject first; if this is the only one, suggest other shorts instead of an empty tray.
  const sameTopic=feed.filter(v=>v.category===current.category&&v.id!==current.id)
  const related=sameTopic.length?sameTopic:feed.filter(v=>v.id!==current.id).slice(0,12)
  // While the buttons are showing, touching them keeps them up for another 3 seconds.
  return <div className={`shorts-view ${device}${calm?' calm':''}`} onPointerDown={()=>{if(!calm) wake()}}>
    <div className="shorts-feed" ref={feedRef}>
      {items.map(({short,key},index)=><section className="short-slide" key={key} data-index={index}>
        <div className="short-frame">
          {index===active&&!timeUp
            ?(short.source==='youtube'?<YouTubeShortPlayer short={short} soundOn={soundOn} setSoundOn={setSoundOn}/>:<iframe src={playerUrl(short.source,short.externalId)} title={short.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>)
            :<button className="short-poster" onClick={()=>goTo(index)} aria-label={`Play ${short.title}`}><ShortThumb short={short}/><span><Play fill="white"/></span></button>}
          {/* While calm, a clear layer over the video: a tap brings the buttons back, a swipe scrolls on. */}
          {index===active&&!timeUp&&calm&&<button className="short-tap" onClick={wake} aria-label="Show buttons"/>}
          {index===active&&!timeUp&&related.length>0&&<div className={`short-tray${trayOpen?'':' closed'}`}>
            <div className="short-tray-head"><span className="short-tray-tag">{short.category}</span><strong>{sameTopic.length?shared.site.texts.shortsRelated:shared.site.texts.shortsMore}</strong><button onClick={()=>setTrayOpen(!trayOpen)} aria-label={trayOpen?'Hide related shorts':'Show related shorts'}>{trayOpen?<ChevronDown/>:<ChevronUp/>}</button></div>
            {trayOpen&&<div className="short-tray-row">{related.map(r=><button key={r.id} onClick={()=>playNext(r.id)}><ShortThumb short={r}/><span>{r.title}</span></button>)}</div>}
          </div>}
          {index===active&&timeUp&&<div className="short-break"><div>☾</div><h2>{shared.site.texts.breakTitle}</h2><p>{shared.site.texts.breakText}</p></div>}
        </div>
        <div className="short-info"><span className="short-tag">{short.category}</span><h2>{short.title}</h2><p>{short.channel}</p></div>
      </section>)}
    </div>
  </div>
}

/** A row of shorts. `offset` starts later in the feed, so repeated rows show different shorts. */
/** `count` overrides how many shorts show (phones show 4: two on top, two below). */
function ShortsShelf({onOpen,section,offset=0,count}:{onOpen:(id:string)=>void;section:HomeSection;offset?:number;count?:number}){
  const shared=useShared()
  const allowed=shared.shorts.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction)&&(shared.age==='All'||v.age===shared.age))
  if(!allowed.length) return null
  return <section className="video-section shorts-shelf"><div className="section-heading"><div>{section.eyebrow&&<p className="eyebrow">{section.eyebrow}</p>}<h2><Clapperboard/> {section.title}</h2></div><button className="see-all" onClick={()=>onOpen(allowed[0].id)}>{shared.site.texts.shortsButton} <ChevronRight/></button></div><div className="shorts-shelf-row">{(()=>{const all=interleaveByCategory(allowed),start=offset%all.length;return [...all.slice(start),...all.slice(0,start)].slice(0,count??section.limit)})().map(short=><button key={short.id} className="short-card" onClick={()=>onOpen(short.id)}><ShortThumb short={short}/><span className="short-card-tag">{short.category}</span><strong>{short.title}</strong></button>)}</div></section>
}


function Logo(){const {site}=useShared();return <div className="logo"><img src={site.brand.logoUrl||'/kidstube-logo.png'} alt={site.brand.name} /></div>}

function createThumbnailFallback(category:string,title:string){
  const safeTitle=title.replace(/[<>&"]/g,'').slice(0,28)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7357E8"/><stop offset="1" stop-color="#43B5F5"/></linearGradient></defs><rect width="640" height="360" rx="24" fill="url(#g)"/><circle cx="510" cy="84" r="52" fill="#FFD45C"/><path d="M420 250c70-80 150-70 180-28-48 74-150 91-180 28z" fill="#BDF2CF"/><text x="42" y="86" fill="#fff" font-family="Nunito,Arial" font-size="30" font-weight="800">${category}</text><text x="42" y="300" fill="#fff" font-family="Nunito,Arial" font-size="24" font-weight="700">${safeTitle}</text></svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

// YouTube answers a missing/removed video with HTTP 200 and a grey 120x90 placeholder,
// so onError alone never fires. Treat that size as a failure and walk a fallback chain:
// hqdefault -> mqdefault -> illustrated SVG card (never an empty grey box).
// An image that swaps to the illustrated card if it cannot load.
function FallbackImg({src,title,category,className='',lazy=false}:{src:string;title:string;category:string;className?:string;lazy?:boolean}){
  const [failed,setFailed]=useState(false)
  return <img className={className} src={failed?createThumbnailFallback(category,title):src} alt={title} loading={lazy?'lazy':undefined} onError={()=>setFailed(true)}/>
}

function Thumbnail(props:{video:Video;className?:string}){
  const source=sourceOf(props.video)
  if(source!=='youtube'){
    if(props.video.thumbnail) return <FallbackImg key={props.video.id} src={props.video.thumbnail} title={props.video.title} category={props.video.category} className={props.className} lazy/>
    return <img className={props.className??''} src={createThumbnailFallback(`${SOURCE_LABELS[source]} video`,props.video.title)} alt={props.video.title}/>
  }
  return <YouTubeThumbnail {...props}/>
}
function YouTubeThumbnail({video,className=''}:{video:Video;className?:string}){
  const sources=[video.thumbnail,`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`]
  const [failure,setFailure]=useState({id:video.id,attempt:0})
  const attempt=failure.id===video.id?failure.attempt:0 // resets when the card shows another video
  const next=()=>setFailure({id:video.id,attempt:attempt+1})
  if(attempt>=sources.length) return <img className={className} src={createThumbnailFallback(video.category,video.title)} alt={video.title}/>
  return <img className={className} src={sources[attempt]} alt={video.title} loading="lazy" decoding="async"
    onLoad={e=>{if(e.currentTarget.naturalWidth<=120) next()}}
    onError={next}/>
}

const FIXED_NAV=['home','shorts','explore','favorites','history']
/** Menu items, bottom bar and pages switched off in the CMS's Features are hidden. */
function featureOn(site:SiteSettings,target:string){
  const f=site.features
  return target==='shorts'?f.shorts:target==='explore'?f.explore:target==='favorites'?f.favorites:target==='history'?f.history:true
}

function AppShell({device}: {device:'desktop'|'tablet'|'mobile'}){
  const shared=useShared()
  const {videos,site}=shared
  const tx=site.texts
  const {selected,setSelected,activeNav:rawNav,setActiveNav,activeCategory,setActiveCategory,age,setAge,search,setSearch,favorites,toggleFavorite,history,addHistory,parentZone,setParentZone,kidsLock,allowedCategories,approvedVideos,ageRestriction}=shared
  const activeNav=featureOn(site,rawNav)?rawNav:'home'
  const searchAllowed=shared.searchAllowed&&site.features.search
  const [drawer,setDrawer]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  // While a short plays on its own, the menus get out of the way (phones).
  const [shortsCalm,setShortsCalm]=useState(false)
  const [searchOpen,setSearchOpen]=useState(false)
  // Extra rows at the end of the home page; more are added whenever the end comes into view.
  const [moreRows,setMoreRows]=useState(2)
  const feedMoreRef=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const sentinel=feedMoreRef.current
    if(!sentinel) return
    const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting) setMoreRows(n=>n+3)},{rootMargin:'600px'})
    observer.observe(sentinel)
    return ()=>observer.disconnect()
  })
  const [shortStart,setShortStart]=useState<string|null>(null)
  const openShorts=(id:string)=>{setShortStart(id);setActiveNav('shorts');setSearch('')}
  const filtered=useMemo(()=>videos.filter(v=>
    (activeNav!=='favorites'||favorites.includes(v.id)) &&
    (activeNav!=='history'||history.includes(v.id)) &&
    (activeCategory==='All'||v.category===activeCategory) &&
    (age==='All'||v.age===age) &&
    approvedVideos.includes(v.id) &&
    allowedCategories.includes(v.category) &&
    (ageRestriction==='All'||v.age===ageRestriction) &&
    (!search||v.title.toLowerCase().includes(search.toLowerCase()))
  ),[videos,activeNav,activeCategory,age,search,favorites,history,approvedVideos,allowedCategories,ageRestriction])
  const browseVideos=filtered
  const accessible=videos.filter(v=>approvedVideos.includes(v.id)&&allowedCategories.includes(v.category)&&(ageRestriction==='All'||v.age===ageRestriction)&&(age==='All'||v.age===age))
  const featuredVideo=accessible.find(v=>v.dbId===site.hero.videoId)??accessible.find(v=>v.category==='Space')??accessible[0]
  const watched=history.map(id=>accessible.find(v=>v.id===id)).filter((v):v is Video=>Boolean(v))
  const selectVideo=(video:Video)=>{
    if(!approvedVideos.includes(video.id)||!allowedCategories.includes(video.category)) return
    if(ageRestriction!=='All'&&video.age!==ageRestriction) return
    shared.setCompleted(false); shared.setPlayback('playing'); shared.setPlaybackPosition(0); setSelected(video); addHistory(video.id)
  }
  const go=(target:NavTarget)=>{
    setActiveNav(target);setSearch('')
    if(target.startsWith('category:')) setActiveCategory(target.slice(9))
    else setActiveCategory('All')
    if(target==='shorts') setShortStart(null)
  }
  if(selected) return <WatchView device={device} video={selected} selectVideo={selectVideo} onBack={()=>setSelected(null)} favorite={favorites.includes(selected.id)} toggleFavorite={()=>toggleFavorite(selected.id)} />
  const isMobile=device==='mobile', isTablet=device==='tablet'
  const rowProps={selectVideo,favorites,toggleFavorite}
  const sectionVideos=(s:HomeSection)=>{
    const f=s.filter
    const list=f.by==='homeRow'?accessible.filter(v=>v.homeRows?.includes(f.value as HomeRow))
      :f.by==='category'?accessible.filter(v=>v.category===f.value)
      :f.by==='source'?accessible.filter(v=>sourceOf(v)===f.value)
      :f.by==='via'?accessible.filter(v=>(v.via??'').toLowerCase()===f.value.toLowerCase())
      :f.by==='parent'?accessible.filter(v=>v.custom)
      :f.by==='latest'?[...accessible].reverse()
      :accessible
    return list.slice(0,s.limit)
  }
  // After every N rows of long videos that have something to show, add a row of shorts.
  const homeWithShorts=()=>{
    const every=site.features.shorts?site.layout.shortsEvery:0
    const shelf=site.home.find(s=>s.type==='shorts')
    const template:HomeSection=shelf?{...shelf,visible:true}:{id:'shorts',type:'shorts',title:'Shorts',eyebrow:'Quick and fun',visible:true,filter:{by:'all',value:''},limit:10}
    let rows=0, extra=0
    const shortsAfterRow=(out:React.ReactNode[])=>{
      if(every>0&&++rows%every===0){
        extra++
        out.push(<ShortsShelf key={`more-shorts-${extra}`} section={template} offset={extra*(isMobile?4:template.limit)} count={isMobile?4:undefined} onOpen={openShorts}/>)
      }
    }
    const page=site.home.flatMap(s=>{
      const out:React.ReactNode[]=[renderSection(s)]
      const isRow=s.visible&&(s.type==='continue'?watched.length>0:s.type==='videos'&&sectionVideos(s).length>0)
      if(isRow) shortsAfterRow(out)
      return out
    })
    // The page never ends: more rows of videos (and shorts) keep coming as the child scrolls.
    if(!accessible.length) return page
    const perRow=isMobile?4:isTablet?4:5
    const stream=endless(accessible,moreRows*perRow)
    for(let r=0;r<moreRows;r++){
      page.push(<VideoSection key={`more-${r}`} title={tx.moreVideos} eyebrow="" videos={stream.slice(r*perRow,(r+1)*perRow)} seeAll={false} {...rowProps}/>)
      shortsAfterRow(page)
    }
    page.push(<div key="feed-more" ref={feedMoreRef} className="feed-more" aria-hidden/>)
    return page
  }
  const renderSection=(s:HomeSection)=>{
    if(!s.visible) return null
    switch(s.type){
      case 'announcement': return site.announcement.text?<Announcement key={s.id}/>:null
      case 'hero': return <Hero key={s.id} onPlay={()=>featuredVideo&&selectVideo(featuredVideo)}/>
      case 'shorts': return site.features.shorts?<ShortsShelf key={s.id} section={s} count={isMobile?4:undefined} onOpen={openShorts}/>:null
      case 'continue': return <VideoSection key={s.id} title={s.title} eyebrow={s.eyebrow} videos={watched.slice(0,s.limit)} {...rowProps}/>
      case 'videos': return <VideoSection key={s.id} title={s.title} eyebrow={s.eyebrow} videos={sectionVideos(s)} {...rowProps}/>
      case 'categories': {
        const tiles=shared.categoryInfo.filter(c=>c.featured&&allowedCategories.includes(c.name)).slice(0,s.limit)
        if(!tiles.length) return null
        return <section key={s.id} className="explore-section"><div className="section-heading"><div>{s.eyebrow&&<p className="eyebrow">{s.eyebrow}</p>}<h2>{s.title}</h2></div></div><div className="category-grid">{tiles.map(c=>{const I=ICONS[c.icon];return <button key={c.name} onClick={()=>{setActiveNav(site.features.explore?'explore':'home');setActiveCategory(c.name);setSearch('')}} style={{background:c.color}}><I/><span>{c.name}</span></button>})}</div></section>
      }
    }
  }
  const library=activeNav==='favorites'||activeNav==='history'
  const fav=activeNav==='favorites'
  const navLabel=(target:string,fallback:string)=>site.nav.find(n=>n.target===target)?.label??fallback
  const bottomItems=([[Home,'home','Home'],[Clapperboard,'shorts','Shorts'],[Compass,'explore','Explore'],[Heart,'favorites','Favorites'],[UserRound,'profile','Profile']] as const).filter(([,target])=>target==='profile'||featureOn(site,target))
  const suggestions=tx.searchSuggestions.split(',').map(t=>t.trim()).filter(Boolean)
  const initial=(site.profile.name.trim()[0]??'A').toUpperCase()
  return <div className={`app-shell ${device}${activeNav==='shorts'&&shortsCalm?' immersive':''}`}>
    {drawer&&<div className="drawer-backdrop" onClick={()=>setDrawer(false)}><aside className="drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><Logo/><button onClick={()=>setDrawer(false)}><X/></button></div><SideNav active={activeNav} go={t=>{go(t);setDrawer(false)}}/></aside></div>}
    <header className="topbar">
      {isMobile&&<button className="icon-btn" onClick={()=>setDrawer(true)}><Menu/></button>}
      <Logo/>
      {!isMobile&&<button className="tablet-menu" onClick={()=>setDrawer(true)}><Menu/></button>}
      {/* Phones show only a search icon; tapping it opens the search box over the top bar. */}
      {searchAllowed&&isMobile&&!searchOpen&&!search&&<button className="icon-btn search-toggle" onClick={()=>setSearchOpen(true)} aria-label="Search"><Search/></button>}
      {searchAllowed&&(!isMobile||searchOpen||search)&&<div className={`searchbox${isMobile?' search-open':''}`}><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={tx.searchPlaceholder} autoFocus={isMobile}/><button onClick={()=>{setSearch('');if(isMobile) setSearchOpen(false)}} aria-label={isMobile?'Close search':'Clear search'}><X size={14}/></button></div>}
      {kidsLock&&<div className="safe-lock" role="status"><ShieldCheck/><span>{tx.safeMode}</span></div>}
      <div className="top-actions">
        {site.features.parentZone&&!kidsLock&&<button className="parent-btn" onClick={()=>{setParentZone(true)}}><ShieldCheck/><span>{tx.parentButton}</span></button>}
        {site.features.parentZone&&kidsLock&&<button className="parent-btn discreet-parent" onClick={()=>{setParentZone(true)}}><ShieldCheck/><span>Parent</span></button>}
        {site.features.favorites&&<button className="icon-btn" onClick={()=>go('favorites')}><Heart/></button>}
        <button className="avatar" onClick={()=>setProfileOpen(true)}>{initial}</button>
      </div>
    </header>
    {!isMobile&&<aside className={`sidebar ${isTablet?'collapsed':''}`}><SideNav active={activeNav} go={go}/></aside>}
    <main className={`main-content${activeNav==='shorts'?' shorts-mode':''}`}>
      {activeNav==='shorts'?<ShortsView key={shortStart??'feed'} device={device} startId={shortStart} onCalm={setShortsCalm}/>:library?<section className="library-page"><div className="library-hero"><div className="library-mascot">{fav?<Heart/>:<History/>}</div><div><p>{fav?tx.favoritesEyebrow:tx.historyEyebrow}</p><h1>{fav?tx.favoritesTitle:tx.historyTitle}</h1><span>{fav?tx.favoritesSubtitle:tx.historySubtitle}</span></div></div>{filtered.length?<div className="video-grid">{filtered.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div>:<div className="empty-state library-empty"><div className="empty-illustration">{fav?<Heart/>:<Play/>}</div><h2>{fav?tx.favoritesEmptyTitle:tx.historyEmptyTitle}</h2><p>{fav?tx.favoritesEmptyText:tx.historyEmptyText}</p><button onClick={()=>go('home')}>{tx.emptyButton}</button></div>}</section>:<>
        <div className="category-row">{['All',...shared.categories.filter(c=>allowedCategories.includes(c))].map(c=><button key={c} className={activeCategory===c?'active':''} onClick={()=>setActiveCategory(c)}>{c}</button>)}</div>
        {site.features.ageFilter&&<div className="filter-row"><div className="age-filter">{(['All','3-5','6-8','9-12'] as const).map(a=><button key={a} className={age===a?'active':''} onClick={()=>setAge(a)}>{a==='All'?'All ages':a==='3-5'?'3–5':a==='6-8'?'6–8':'9–12'}</button>)}</div></div>}
        {activeNav==='explore'?<ExplorePage videos={videos} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite} setCategory={(category)=>{setActiveCategory(category);setActiveNav(category==='All'?'home':'explore')}}/>:
        search||activeCategory!=='All'?<section className="library-page">{search?null:<div className="category-banner"><div className="category-mascot">{(()=>{const info=shared.categoryInfo.find(c=>c.name===activeCategory);const I=info?ICONS[info.icon]:Sparkles;return <I/>})()}</div><div><p>{tx.categoryEyebrow}</p><h1>{activeCategory}</h1><span>{tx.categorySubtitle}</span></div><div className="category-stats"><strong>{browseVideos.length}</strong><span>{tx.categoryCount}</span></div></div>}<div className="section-heading"><div><p className="eyebrow">{search?'Search results':'Browse category'}</p><h1>{search||activeCategory}</h1></div></div>{browseVideos.length?<div className="video-grid">{browseVideos.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div>:<div className="empty-state"><Search size={38}/><h2>{tx.noResultsTitle}</h2><p>{tx.noResultsText}</p>{search&&suggestions.length>0&&<div className="suggested-searches"><strong>Try exploring:</strong>{suggestions.map(term=><button key={term} onClick={()=>setSearch(term)}>{term}</button>)}</div>}<div className="empty-popular">{accessible.slice(0,4).map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div></div>}</section>:<>
          {homeWithShorts()}
        </>}
      </>}
    </main>
    {isMobile&&<nav className="bottom-nav">{bottomItems.map(([I,target,fallback])=><button key={target} className={activeNav===target?'active':''} onClick={()=>{if(target==='profile') setProfileOpen(true); else go(target)}}><I/><span>{target==='profile'?fallback:navLabel(target,fallback)}</span></button>)}</nav>}
    {profileOpen&&<div className="modal-backdrop" onClick={()=>setProfileOpen(false)}><section className="profile-modal" onClick={e=>e.stopPropagation()}><button className="profile-close" onClick={()=>setProfileOpen(false)}><X/></button><div className="profile-avatar">{initial}</div><h2>{site.profile.name}</h2><p>{kidsLock?tx.safeMode:site.profile.subtitle}</p><div className="profile-stats"><div><strong>{favorites.length}</strong><span>Favorites</span></div><div><strong>{history.length}</strong><span>Watched</span></div><div><strong>{approvedVideos.length}</strong><span>Approved</span></div></div>{site.features.favorites&&<button className="profile-action" onClick={()=>{setProfileOpen(false);go('favorites')}}><Heart/> Open favorites</button>}</section></div>}
    {parentZone&&site.features.parentZone&&<ParentZone onClose={()=>setParentZone(false)} device={device}/>}
  </div>
}

function Announcement(){
  const {announcement:a}=useShared().site
  const style={background:a.color,color:a.textColor}
  return a.link?<a className="announcement" style={style} href={a.link} target="_blank" rel="noopener noreferrer">{a.text}<ChevronRight/></a>:<div className="announcement" style={style}>{a.text}</div>
}

function Hero({onPlay}:{onPlay:()=>void}){
  const {hero:h}=useShared().site
  return <section className="featured" style={{background:`linear-gradient(125deg,${h.colorFrom} 0%,${h.colorTo} 100%)`}}>
    <div className="featured-art">{h.imageUrl?<img className="featured-image" src={h.imageUrl} alt=""/>:<><div className="planet"></div><div className="rocket"><Telescope/></div><div className="feature-stars">✦　·　✦</div></>}</div>
    <div className="featured-copy" style={{color:h.textColor}}>{h.badge&&<span className="feature-badge">{h.badge}</span>}<h1>{h.title}</h1>{h.subtitle&&<p>{h.subtitle}</p>}{h.buttonText&&<button onClick={onPlay}><Play fill="currentColor"/> {h.buttonText}</button>}</div>
  </section>
}

function ExplorePage({videos,selectVideo,favorites,toggleFavorite,setCategory}:{videos:Video[];selectVideo:(video:Video)=>void;favorites:string[];toggleFavorite:(id:string)=>void;setCategory:(category:string)=>void}){
  const shared=useShared()
  const tx=shared.site.texts
  const accessible=videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction)&&(shared.age==='All'||v.age===shared.age))
  const visibleCategories=shared.categoryInfo.filter(c=>c.featured&&shared.allowedCategories.includes(c.name))
  return <section className="explore-page">
    <div className="explore-hero"><div><p>{tx.exploreEyebrow}</p><h1>{tx.exploreTitle}</h1><span>{tx.exploreSubtitle}</span></div><div className="explore-orbit"><Telescope/></div></div>
    <div className="explore-category-grid">{visibleCategories.map((category,index)=>{const I=ICONS[category.icon];return <button key={category.name} className={`explore-category explore-category-${index%3}`} onClick={()=>setCategory(category.name)}><span><I/>{category.name}</span><ChevronRight/></button>})}</div>
    <VideoSection title={tx.exploreRow} eyebrow="" videos={accessible.slice(0,12)} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
  </section>
}

function SideNav({active,go}:{active:string,go:(target:NavTarget)=>void}){
  const {kidsLock,allowedCategories,site}=useShared()
  const visible=site.nav.filter(item=>{
    if(!item.visible||!featureOn(site,item.target)) return false
    // in Safe Kids Mode, links to categories the parent turned off are hidden
    if(item.target.startsWith('category:')) return !kidsLock||allowedCategories.includes(item.target.slice(9))
    return FIXED_NAV.includes(item.target)
  })
  return <nav className="side-nav">{visible.map(item=>{const Icon=ICONS[item.icon];return <button key={item.id} className={active===item.target?'active':''} onClick={()=>go(item.target)}><Icon/><span>{item.label}</span></button>})}</nav>
}

function VideoSection({title,eyebrow,videos,selectVideo,favorites,toggleFavorite,seeAll=true}:{title:string,eyebrow:string,videos:Video[],selectVideo:(v:Video)=>void,favorites:string[],toggleFavorite:(id:string)=>void,seeAll?:boolean}){
  const shared=useShared()
  const visible=videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  if(!visible.length) return null
  return <section className="video-section"><div className="section-heading"><div>{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2></div>{seeAll&&<button onClick={()=>{const first=visible[0];shared.setActiveCategory(first.category);shared.setActiveNav(shared.site.features.explore?'explore':'home');shared.setSearch('')}}>{shared.site.texts.seeAll} <ChevronRight/></button>}</div><div className="card-row">{visible.map((v,i)=><VideoCard key={`${v.id}-${i}`} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div></section>
}

function VideoCard({video,onSelect,favorite,onFavorite}:{video:Video,onSelect:()=>void,favorite:boolean,onFavorite:()=>void}){return <article className="video-card"><button className="thumb" onClick={onSelect}><Thumbnail video={video}/><span className="duration">{video.duration}</span><span className="play-circle"><Play fill="white"/></span></button><div className="card-info"><button className="card-title" onClick={onSelect}><h3>{video.title}</h3></button><p>{video.channel}</p><div><span>{video.category}</span><span className="age-pill">{video.age} years</span><button className={favorite?'liked':''} onClick={onFavorite}><Heart fill={favorite?'currentColor':'none'}/></button></div></div></article>}

function WatchView({device,video,selectVideo,onBack,favorite,toggleFavorite}:{device:'desktop'|'tablet'|'mobile';video:Video;selectVideo:(v:Video)=>void;onBack:()=>void;favorite:boolean;toggleFavorite:()=>void}){
  const shared=useShared()
  const accessible=shared.videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  // Videos to scroll through while one plays: the same subject first, then everything else.
  // They come in batches as the child scrolls down, starting again for each new video.
  const allNext=accessible.filter(v=>v.category===video.category&&v.id!==video.id).concat(accessible.filter(v=>v.category!==video.category&&v.id!==video.id))
  const [batch,setBatch]=useState({for:video.id,count:12})
  const shown=batch.for===video.id?batch.count:12
  // never runs out: after every video, they come again in a new order
  const curated=endless(allNext,shown)
  const moreRef=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const sentinel=moreRef.current
    if(!sentinel) return
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting) setBatch(b=>({for:video.id,count:(b.for===video.id?b.count:12)+12}))
    },{rootMargin:'400px'})
    observer.observe(sentinel)
    return ()=>observer.disconnect()
  },[video.id,shown])

  const ytRef=useRef<YouTubePlayerHandle>(null)
  // The video that YouTube refused to play here (removed, private or not allowed in other sites).
  const [unplayableId,setUnplayableId]=useState<string|null>(null)
  const unplayable=unplayableId===video.id

  const limitSeconds=(shared.parentMinutes+shared.bonusMinutes)*60
  const timeUp=shared.watchedToday>=limitSeconds
  const {playback,addWatchTime,setPlayback}=shared
  const source=sourceOf(video)
  const isReel=source!=='youtube' // other platforms' players cannot report play/pause to us
  const isVertical=VERTICAL_SOURCES.includes(source)
  // Full screen turns the phone sideways for wide videos, whether it was our Fullscreen button
  // or the player's own one, and lets it turn back when full screen ends.
  // Full screen is on our player box (not the video frame) so the parent lock can sit on top.
  // Phones without real full screen (iPhone) get the player stretched over the whole page.
  const playerRef=useRef<HTMLDivElement>(null)
  const [realFull,setRealFull]=useState(false)
  const [pageFull,setPageFull]=useState(false)
  const isFull=realFull||pageFull
  const {screenLocked,setScreenLocked}=shared
  const [pin,setPin]=useState<null|'create'|'check'>(null)
  const enterFull=()=>{
    const box=playerRef.current
    if(box&&document.fullscreenEnabled&&box.requestFullscreen) box.requestFullscreen().catch(()=>setPageFull(true))
    else setPageFull(true)
  }
  const exitFull=()=>{setPageFull(false);if(document.fullscreenElement) document.exitFullscreen().catch(()=>{})}
  // Locking also goes full screen, so the child stays on the video.
  const lockScreen=()=>{if(!isFull) enterFull(); if(hasParentPin()) setScreenLocked(true); else setPin('create')}
  // Phone back button (KIDSTube Android app): while locked it asks for the PIN instead of leaving.
  useEffect(()=>{
    const w=window as Window&{kidstubeBack?:()=>boolean}
    w.kidstubeBack=()=>{
      if(!screenLocked) return false
      setPin('check')
      return true
    }
    return ()=>{delete w.kidstubeBack}
  },[screenLocked])
  useEffect(()=>{
    const orientation=screen.orientation as ScreenOrientation&{lock?:(o:string)=>Promise<void>}
    const onChange=()=>{
      setRealFull(Boolean(document.fullscreenElement))
      if(document.fullscreenElement){if(!isVertical) orientation?.lock?.('landscape').catch(()=>{})}
      else orientation?.unlock?.()
    }
    document.addEventListener('fullscreenchange',onChange)
    return ()=>document.removeEventListener('fullscreenchange',onChange)
  },[isVertical])
  const pinPad=pin&&<PinPad mode={pin} title={pin==='create'?'Parent lock':'Unlock the screen'} onCancel={()=>setPin(null)} onDone={()=>{setPin(null);setScreenLocked(pin==='create')}}/>
  useEffect(()=>{
    // Instagram's player cannot report play/pause, so a reel counts while it is on screen.
    if((!isReel&&playback!=='playing')||timeUp) return
    return countWatchTime(addWatchTime)
  },[isReel,playback,timeUp,addWatchTime])
  useEffect(()=>{ if(timeUp&&playback==='playing') setPlayback('paused') },[timeUp,playback,setPlayback])
  // The next video: same subject first, preferring one not watched lately.
  const nextVideo=()=>allNext.find(v=>!shared.history.includes(v.id))??allNext[0]
  const finished=(cannotPlay:boolean)=>{
    setPlayback('paused')
    // Parent lock: keep playing related videos, without leaving full screen.
    if(screenLocked){const next=nextVideo();if(next){selectVideo(next);return}}
    setUnplayableId(cannotPlay?video.id:null)
    shared.setCompleted(true)
  }

  const replay=()=>{
    shared.setCompleted(false)
    shared.setPlaybackPosition(0)
    ytRef.current?.replay()
    shared.setPlayback('playing')
  }
  const backHome=()=>{shared.setSelected(null);shared.setActiveNav('home');shared.setActiveCategory('All');shared.setSearch('');shared.setCompleted(false);shared.setPlayback('paused');onBack()}
  const explore=()=>{shared.setSelected(null);shared.setActiveNav(shared.site.features.explore?'explore':'home');shared.setActiveCategory(video.category);shared.setSearch('');shared.setCompleted(false);shared.setPlayback('paused');onBack()}

  return <div className={`watch-shell ${device}`}><header className="watch-top"><button className="icon-btn" onClick={onBack}><ChevronLeft/></button><Logo/><div className="watch-actions"><button className={favorite?'liked':''} onClick={toggleFavorite}><Heart fill={favorite?'currentColor':'none'}/></button><button onClick={()=>{shared.setSelected(null);shared.setActiveNav(shared.site.features.explore?'explore':'home');shared.setActiveCategory('All');shared.setSearch('')}}><Search/></button><button className="avatar" onClick={()=>{shared.setSelected(null);shared.setActiveNav(shared.site.features.favorites?'favorites':'home')}}>{(shared.site.profile.name.trim()[0]??'A').toUpperCase()}</button></div></header><main className="watch-content"><section className="watch-main"><div ref={playerRef} className={`player${isVertical?' reel':''}${pageFull?' page-full':''}${isFull?' is-full':''}`}>{device==='mobile'&&!isFull&&<button className="player-back" onClick={onBack} aria-label="Back"><ChevronLeft/></button>}{timeUp?null:isReel?<iframe key={video.id} src={playerUrl(source,externalIdOf(video))} title={video.title} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowFullScreen/>:<YouTubePlayer ref={ytRef} videoId={externalIdOf(video)} title={video.title} poster={video.thumbnail||thumbnailUrl('youtube',externalIdOf(video),'video')} isFull={isFull} locked={screenLocked} onToggleFull={isFull?exitFull:enterFull} onLock={lockScreen} onUnlock={()=>setPin('check')} onPlaying={()=>{shared.setCompleted(false);setPlayback('playing')}} onPaused={()=>setPlayback('paused')} onEnded={()=>finished(false)} onError={()=>finished(true)}/>}
    {timeUp&&<div className="completion-screen time-up"><div className="completion-badge">☾</div><p className="completion-kicker">TIME FOR A BREAK</p><h1>{shared.site.texts.breakTitle}</h1><p>You watched {Math.floor(shared.watchedToday/60)} minutes. {shared.site.texts.breakText}</p><div className="completion-actions"><button onClick={backHome}><Home/><span>Back to home</span></button></div></div>}
    {!timeUp&&shared.completed&&<div className="completion-screen"><div className="confetti c1"></div><div className="confetti c2"></div><div className="confetti c3"></div><div className="completion-badge">{unplayable?'!':'★'}</div><p className="completion-kicker">{unplayable?'THIS VIDEO CAN’T PLAY HERE':shared.site.texts.doneKicker}</p><h1>{unplayable?'Pick another video':shared.site.texts.doneTitle}</h1>{!unplayable&&<p>{shared.site.texts.doneText}</p>}<div className="completion-actions">{!unplayable&&<button onClick={replay}>↻ <span>Watch again</span></button>}<button onClick={backHome}><Home/><span>Back to home</span></button><button onClick={explore}><Compass/><span>Explore more</span></button></div>{allNext.length>0&&<p className="completion-next">{shared.site.texts.watchNext}</p>}<div className="completion-videos">{allNext.slice(0,4).map(v=><button key={v.id} onClick={()=>selectVideo(v)}><Thumbnail video={v}/><span>{v.title}</span></button>)}</div></div>}
    {isReel&&!timeUp&&!pin&&!(screenLocked&&isFull)&&<div className="player-tools">{isFull&&!screenLocked&&<button className="player-lock" onClick={lockScreen}><Lock/><span>Parent lock</span></button>}<button onClick={isFull?exitFull:enterFull} aria-label={isFull?'Exit full screen':'Full screen'}>{isFull?<Minimize2/>:<Maximize2/>}</button></div>}
    {/* Locked reel: nothing under this layer can be touched; only the small lock opens the PIN pad. */}
    {isReel&&screenLocked&&isFull&&!pin&&<div className="screen-shield"><button className="shield-unlock" onClick={()=>setPin('check')} aria-label="Unlock (parent)"><Lock/></button></div>}
    {isFull&&pinPad}
  </div><div className="watch-title-row"><h1 title={video.title}>{video.title}</h1><div className="watch-buttons"><button className={favorite?'liked':''} onClick={toggleFavorite} aria-label="Favorite"><Heart fill={favorite?'currentColor':'none'}/></button></div></div></section><aside className="related" aria-label={shared.site.texts.watchNext}>{curated.map((v,i)=><button className="related-card" key={`${v.id}-${i}`} onClick={()=>selectVideo(v)}><Thumbnail video={v}/><div><h3>{v.title}</h3><p>{v.channel}</p><span>{v.duration}</span></div></button>)}{allNext.length>0&&<div ref={moreRef} className="related-more" aria-hidden/>}</aside></main>
    {/* Left full screen while locked: go back to the video, or a parent types the PIN. */}
    {screenLocked&&!isFull&&<div className="screen-lock-page"><div className="screen-lock-card"><button className="lock-back" onClick={()=>{setPin(null);enterFull()}}><Play fill="currentColor"/> Back to the video</button><PinPad mode="check" title="Screen locked by a parent" onDone={()=>{setPin(null);setScreenLocked(false)}}/></div></div>}
    {!isFull&&!screenLocked&&pinPad}
  </div>
}

function ParentZone({onClose,device}:{onClose:()=>void;device:'desktop'|'tablet'|'mobile'}){
  const shared=useShared()
  const minutes=shared.parentMinutes,setMinutes=shared.setParentMinutes
  const [videoSearch,setVideoSearch]=useState('')
  const [videoCategory,setVideoCategory]=useState('All')
  const [tab,setTab]=useState<'overview'|'categories'|'videos'|'preferences'>('overview')
  const closeParent=()=>{if(!pinStep) onClose()}
  // The parent PIN for the full-screen lock: changing it asks for the old one first.
  const [hasPin,setHasPin]=useState(hasParentPin)
  // PIN changes and the secret question both ask for the current PIN first.
  const [pinStep,setPinStep]=useState<null|'check'|'create'|'checkForQuestion'|'question'|'checkForEmail'|'email'>(null)
  const [hasQuestion,setHasQuestion]=useState(()=>Boolean(recoveryQuestion()))
  const [email,setEmail]=useState(recoveryEmail)
  const [link,setLink]=useState('')
  const [newTitle,setNewTitle]=useState('')
  const [newCategory,setNewCategory]=useState(shared.categories[0]??'Educational')
  const [newAge,setNewAge]=useState<Age>('6-8')
  const [addMessage,setAddMessage]=useState('')
  const addVideo=()=>{
    const parsed=parseVideoLink(link)
    if(!parsed){setAddMessage('Paste a link from YouTube, Instagram, TikTok, Vimeo or Dailymotion.');return}
    const id=appId(parsed.source,parsed.externalId)
    if(shared.videos.some(v=>v.id===id)||shared.shorts.some(v=>v.id===id)){setAddMessage('That video is already in KIDSTube.');return}
    const label=SOURCE_LABELS[parsed.source]
    const title=newTitle.trim()||`${label} video`
    shared.addCustomVideo({id,externalId:parsed.externalId,title,channel:label,duration:VERTICAL_SOURCES.includes(parsed.source)?'Reel':'',category:newCategory,age:newAge,thumbnail:thumbnailUrl(parsed.source,parsed.externalId,'video'),description:`Added by a parent from ${label}.`,source:parsed.source,custom:true})
    setLink('');setNewTitle('');setAddMessage(`Added “${title}”.`)
  }
  const managed:Video[]=[...shared.videos,...shared.shorts.map(v=>({...v,duration:'Short',thumbnail:v.source==='youtube'?shortThumb(v.externalId):v.thumbnail,description:'',via:`${SOURCE_LABELS[v.source]} short`}))]
  const filteredManaged=managed.filter(v=>(videoCategory==='All'||v.category===videoCategory)&&v.title.toLowerCase().includes(videoSearch.toLowerCase()))

  return <div className="modal-backdrop" onClick={closeParent}><section className={`parent-modal ${device}`} onClick={e=>e.stopPropagation()}><header><div><ShieldCheck/><div><p>PARENT CONTROLS</p><h2>Parent Zone</h2></div></div><button onClick={closeParent}><X/></button></header><div className="parent-tabs">{[['overview','Overview'],['categories','Categories'],['videos','Approved videos'],['preferences','Preferences']].map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id as any)}>{label}</button>)}</div>
  {tab==='overview'&&<div className="parent-scroll"><div className="parent-section lock-section"><div><ShieldCheck/><div><h3>Kids Lock Mode</h3><p>Keep the child inside approved content.</p></div></div><button className={`toggle ${shared.kidsLock?'on':''}`} onClick={()=>shared.setKidsLock(!shared.kidsLock)}><span/></button></div>{shared.kidsLock&&<div className="safe-lock-preview">{shared.site.texts.safeMode}</div>}<div className="parent-section"><h3>Age restrictions</h3><div className="age-options">{(['All','3-5','6-8','9-12'] as const).map(a=><button key={a} className={shared.ageRestriction===a?'active':''} onClick={()=>shared.setAgeRestriction(a)}>{a==='All'?'All ages':a}</button>)}</div></div><div className="parent-section"><h3>Daily screen time</h3><div className="range-row"><span>{minutes} min</span><input type="range" min="15" max="180" step="15" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/></div><p className="section-help">Watched today: {Math.floor(shared.watchedToday/60)} min{shared.bonusMinutes?` (+${shared.bonusMinutes} min added)`:""}. When the limit is reached, KIDSTube shows a break screen.</p><button className="add-time" onClick={()=>shared.addBonusMinutes(15)}>+15 min today</button></div></div>}
  {tab==='categories'&&<div className="parent-scroll"><div className="parent-section"><h3>Manage Allowed Categories</h3><p className="section-help">Choose exactly what appears in the child interface.</p><div className="category-switches">{shared.categories.map(category=><label key={category}><span>{category}</span><input type="checkbox" checked={shared.allowedCategories.includes(category)} onChange={()=>shared.toggleAllowedCategory(category)}/><i/></label>)}</div></div></div>}
  {tab==='videos'&&<div className="parent-scroll"><div className="manage-videos"><div className="add-video"><h3>Add a video</h3><p className="section-help">Paste a link from YouTube, Instagram, TikTok, Vimeo or Dailymotion. Only public videos that allow embedding will play.</p><input value={link} onChange={e=>{setLink(e.target.value);setAddMessage('')}} placeholder="https://www.instagram.com/reel/… or https://youtu.be/…"/><input value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="Title (what your child will see)"/><div className="add-video-row"><select value={newCategory} onChange={e=>setNewCategory(e.target.value)}>{shared.categories.map(c=><option key={c}>{c}</option>)}</select><select value={newAge} onChange={e=>setNewAge(e.target.value as Age)}>{(['3-5','6-8','9-12'] as const).map(a=><option key={a} value={a}>Age {a}</option>)}</select><button onClick={addVideo}>Add video</button></div>{addMessage&&<p className="add-message">{addMessage}</p>}</div><h3>Manage Approved Videos</h3><div className="manage-filters"><div className="manage-search"><Search/><input value={videoSearch} onChange={e=>setVideoSearch(e.target.value)} placeholder="Search video titles"/></div><select value={videoCategory} onChange={e=>setVideoCategory(e.target.value)}><option>All</option>{shared.categories.map(c=><option key={c}>{c}</option>)}</select></div><div className="approved-list">{filteredManaged.map(video=><div className="approved-row" key={video.id}><Thumbnail video={video}/><div><strong>{video.title}</strong><span>{video.category} · Age {video.age} · {video.source==='instagram'?'Instagram':video.via??'YouTube'}</span>{video.custom&&<button className="remove-video" onClick={()=>shared.removeCustomVideo(video.id)}>Remove</button>}</div><button className={shared.approvedVideos.includes(video.id)?'approved':'blocked'} onClick={()=>shared.toggleApprovedVideo(video.id)}>{shared.approvedVideos.includes(video.id)?'Approved':'Blocked'}</button></div>)}</div></div></div>}
  {tab==='preferences'&&<div className="parent-scroll"><div className="parent-section"><h3>Search Permissions</h3><div className="permission-row"><span>Allow child search</span><button className={`toggle ${shared.searchAllowed?'on':''}`} onClick={()=>shared.setSearchAllowed(!shared.searchAllowed)}><span/></button></div></div><div className="parent-section"><h3>Parent lock PIN</h3><p className="section-help">In full screen, “Parent lock” keeps the child on the video until this PIN is entered.</p><div className="permission-row"><span>{hasPin?'PIN is set':'No PIN yet'}</span><button className="pin-change" onClick={()=>setPinStep(hasPin?'check':'create')}>{hasPin?'Change PIN':'Set PIN'}</button></div>{hasPin&&<div className="permission-row"><span>{hasQuestion?'Secret question is set':'No secret question: a forgotten PIN cannot be reset'}</span><button className="pin-change" onClick={()=>setPinStep('checkForQuestion')}>{hasQuestion?'Change':'Set'}</button></div>}{hasPin&&<div className="permission-row"><span>{email?`Recovery email: ${maskEmail(email)}`:'No recovery email'}</span><button className="pin-change" onClick={()=>setPinStep('checkForEmail')}>{email?'Change':'Set'}</button></div>}<p className="section-help">Forgot the PIN? Tap “Forgot PIN?” on the PIN screen, then answer the secret question or get a code by email to choose a new one.</p></div><p className="parent-note">Settings are saved on this device and apply straight away.</p></div>}
  <button className="save-parent" onClick={closeParent}>Save settings</button></section>
  {pinStep&&<div className="pin-overlay" onClick={e=>e.stopPropagation()}>{pinStep==='email'
    ?<EmailForm onCancel={()=>setPinStep(null)} onDone={()=>{setPinStep(null);setEmail(recoveryEmail())}}/>
    :pinStep==='question'
    ?<QuestionForm intro="If the PIN is forgotten, the answer to this question lets you choose a new one. Pick something a child cannot guess." onCancel={()=>setPinStep(null)} onSaved={()=>{setPinStep(null);setHasQuestion(true)}}/>
    :<PinPad key={pinStep} mode={pinStep==='create'?'create':'check'} title={pinStep==='create'?'New parent PIN':'Current PIN'} onCancel={()=>setPinStep(null)} onDone={result=>{
      setHasQuestion(Boolean(recoveryQuestion()))
      setEmail(recoveryEmail())
      if(pinStep==='checkForQuestion') setPinStep('question')
      else if(pinStep==='checkForEmail') setPinStep('email')
      else if(pinStep==='check'&&!result?.reset) setPinStep('create')
      else{setPinStep(null);setHasPin(true)}
    }}/>}</div>}
  </div>
}

/**
 * Once per browser: settings saved before small subjects were combined into sections.
 * A section stays blocked only if the parent had blocked every subject in it, and videos
 * a parent added move to their subject's section.
 */
function migrateMergedCategories(){
  try{
    // how many merge steps this browser has already applied ('1' was written by the first one)
    const done=Number(localStorage.getItem('kidstube:categoriesMerged')??0)||0
    if(done>=CATEGORY_MERGES.length) return
    let blocked=JSON.parse(localStorage.getItem('kidstube:blockedCategories')??'[]') as string[]
    let custom=JSON.parse(localStorage.getItem('kidstube:customVideos')??'[]') as {category?:string}[]
    if(!Array.isArray(blocked)) blocked=[]
    if(!Array.isArray(custom)) custom=[]
    for(let step=done;step<CATEGORY_MERGES.length;step++){
      const merged=new Set(Object.values(CATEGORY_MERGES[step]).flat())
      const next=blocked.filter(name=>!merged.has(name))
      for(const [section,names] of Object.entries(CATEGORY_MERGES[step])) if(names.every(n=>blocked.includes(n))) next.push(section)
      blocked=[...new Set(next)]
      custom=custom.map(v=>typeof v?.category==='string'?{...v,category:mergedInStep(step,v.category)}:v)
    }
    localStorage.setItem('kidstube:blockedCategories',JSON.stringify(blocked))
    localStorage.setItem('kidstube:customVideos',JSON.stringify(custom))
    localStorage.setItem('kidstube:categoriesMerged',String(CATEGORY_MERGES.length))
  }catch{/* storage blocked: nothing saved to move */}
}
migrateMergedCategories()

function usePersistent<T>(key:string,initial:T){
  const [value,setValue]=useState<T>(()=>{
    try{const raw=localStorage.getItem('kidstube:'+key);return raw===null?initial:JSON.parse(raw) as T}catch{return initial}
  })
  useEffect(()=>{try{localStorage.setItem('kidstube:'+key,JSON.stringify(value))}catch{/* storage full or blocked */}},[key,value])
  return [value,setValue] as const
}

/**
 * A parent setting. Until the parent changes it on this device it follows the default set in
 * the CMS (Features & defaults); after that the parent's choice is kept.
 * `legacy` reads the value an older version saved, when it differs from that version's default.
 */
function useParentSetting<T>(key:string,fallback:T,legacy?:{key:string;default:T}){
  const [stored,setStored]=useState<T|null>(()=>{
    try{
      const raw=localStorage.getItem('kidstube:parent.'+key)
      if(raw!==null) return JSON.parse(raw) as T
      if(legacy){const old=localStorage.getItem('kidstube:'+legacy.key);if(old!==null&&JSON.stringify(JSON.parse(old))!==JSON.stringify(legacy.default)) return JSON.parse(old) as T}
    }catch{/* ignore */}
    return null
  })
  const set=useCallback((value:T)=>{setStored(value);try{localStorage.setItem('kidstube:parent.'+key,JSON.stringify(value))}catch{/* storage full */}},[key])
  return [stored??fallback,set] as const
}

const today=()=>new Date().toLocaleDateString('en-CA')
const deviceFor=(width:number):'desktop'|'tablet'|'mobile'=>width>=1100?'desktop':width>=700?'tablet':'mobile'
// Opened inside the CMS's live preview: show the settings being edited before they are saved.
const IS_PREVIEW=new URLSearchParams(window.location.search).has('preview')&&window.parent!==window

export default function App(){
  const [catalog,setCatalog]=useState<AppCatalog>(()=>{
    try{const cached=localStorage.getItem('kidstube:catalog');if(cached) return fromCache(cached)}catch{/* ignore */}
    return OFFLINE_CATALOG
  })
  useEffect(()=>{
    let cancelled=false
    fetch('/api/catalog').then(r=>r.ok?r.json() as Promise<ApiCatalog>:Promise.reject(new Error(String(r.status)))).then(data=>{
      if(cancelled) return
      const next=toAppCatalog(data)
      setCatalog(next)
      if(!IS_PREVIEW) try{localStorage.setItem('kidstube:catalog',JSON.stringify(next))}catch{/* storage full */}
    }).catch(()=>{/* offline or no API: keep the cached/bundled catalog */})
    return ()=>{cancelled=true}
  },[])
  const [previewSite,setPreviewSite]=useState<SiteSettings|null>(null)
  useEffect(()=>{
    if(!IS_PREVIEW) return
    const receive=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin||event.source!==window.parent) return
      const data=event.data as {type?:string;site?:unknown}|null
      if(data?.type==='kidstube:preview') setPreviewSite(normalizeSite(data.site))
    }
    window.addEventListener('message',receive)
    window.parent.postMessage({type:'kidstube:preview-ready'},window.location.origin)
    return ()=>window.removeEventListener('message',receive)
  },[])
  const site=previewSite??catalog.site
  useEffect(()=>applySite(site),[site])
  const [selected,setSelected]=useState<Video|null>(null)
  const [favorites,setFavorites]=usePersistent<string[]>('favorites',[])
  const [history,setHistory]=usePersistent<string[]>('history',[])
  const [activeNav,setActiveNav]=useState('home')
  const [activeCategory,setActiveCategory]=useState('All')
  const [age,setAge]=useState<Age|'All'>('All')
  const [search,setSearch]=useState('')
  const [parentZone,setParentZone]=useState(false)
  const [playback,setPlayback]=useState<'playing'|'paused'>('paused')
  const [playbackPosition,setPlaybackPosition]=useState(0)
  const [completed,setCompleted]=useState(false)
  const [parentAge,setParentAge]=usePersistent('parentAge','Curious Learners')
  const [parentMinutes,setParentMinutes]=useParentSetting('minutes',site.parent.dailyMinutes,{key:'parentMinutes',default:60})
  const [screenLocked,setScreenLocked]=usePersistent<boolean>('screenLocked',false)
  // While locked, the phone's back button stays on this page.
  useEffect(()=>{
    if(!screenLocked) return
    window.history.pushState({kidstubeLock:true},'')
    const stay=()=>window.history.pushState({kidstubeLock:true},'')
    window.addEventListener('popstate',stay)
    return ()=>window.removeEventListener('popstate',stay)
  },[screenLocked])
  // The KIDSTube Android app: keep the phone on this app while locked (app pinning), and let
  // its back button know the screen is locked.
  useEffect(()=>{
    const w=window as Window&{kidstubeLocked?:boolean;KidsTubeApp?:{setLocked?:(locked:boolean)=>void}}
    w.kidstubeLocked=screenLocked
    try{w.KidsTubeApp?.setLocked?.(screenLocked)}catch{/* not in the app */}
  },[screenLocked])
  const [kidsLock,setKidsLock]=useParentSetting('kidsLock',site.parent.kidsLock,{key:'kidsLock',default:false})
  const [blockedCategories,setBlockedCategories]=usePersistent<string[]>('blockedCategories',[])
  const allowedCategories=useMemo(()=>catalog.categories.filter(c=>!blockedCategories.includes(c)),[catalog.categories,blockedCategories])
  const [customVideos,setCustomVideos]=usePersistent<Video[]>('customVideos',[])
  const allVideos=useMemo(()=>[...catalog.videos,...customVideos],[catalog.videos,customVideos])
  // Store what the parent blocked, so videos added later are approved by default.
  const [blockedVideos,setBlockedVideos]=usePersistent<string[]>('blockedVideos',[])
  const approvedVideos=useMemo(()=>[...allVideos,...catalog.shorts].filter(v=>!blockedVideos.includes(v.id)).map(v=>v.id),[allVideos,catalog.shorts,blockedVideos])
  const addCustomVideo=(video:Video)=>setCustomVideos(prev=>[video,...prev])
  const removeCustomVideo=(id:string)=>{setCustomVideos(prev=>prev.filter(v=>v.id!==id));setBlockedVideos(prev=>prev.filter(v=>v!==id))}
  const [searchAllowed,setSearchAllowed]=useParentSetting('searchAllowed',site.parent.searchAllowed,{key:'searchAllowed',default:true})
  const [ageRestriction,setAgeRestriction]=useParentSetting<'All'|'3-5'|'6-8'|'9-12'>('ageRestriction',site.parent.ageRestriction,{key:'ageRestriction',default:'All'})
  const [screenTime,setScreenTime]=usePersistent('screenTime',{day:today(),seconds:0,bonus:0})
  const [device,setDevice]=useState(()=>deviceFor(window.innerWidth))
  useEffect(()=>{
    const onResize=()=>setDevice(deviceFor(window.innerWidth))
    window.addEventListener('resize',onResize)
    return ()=>window.removeEventListener('resize',onResize)
  },[])
  // Get YouTube's player ready while the child is still choosing, so videos start at once.
  const warmId=allVideos.find(v=>sourceOf(v)==='youtube')
  useEffect(()=>{
    if(!warmId) return
    const timer=window.setTimeout(()=>warmUpYouTube(externalIdOf(warmId)),1200)
    return ()=>window.clearTimeout(timer)
  },[warmId])
  const todayTime=screenTime.day===today()?screenTime:{day:today(),seconds:0,bonus:0}
  const addWatchTime=useCallback((seconds:number)=>setScreenTime(prev=>prev.day===today()?{...prev,seconds:prev.seconds+seconds}:{day:today(),seconds,bonus:0}),[setScreenTime])
  const addBonusMinutes=useCallback((minutes:number)=>setScreenTime(prev=>prev.day===today()?{...prev,bonus:prev.bonus+minutes}:{day:today(),seconds:0,bonus:minutes}),[setScreenTime])
  const toggleFavorite=(id:string)=>setFavorites(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])
  const addHistory=(id:string)=>setHistory(prev=>[id,...prev.filter(x=>x!==id)].slice(0,12))
  const toggleAllowedCategory=(category:string)=>setBlockedCategories(prev=>prev.includes(category)?prev.filter(c=>c!==category):[...prev,category])
  const toggleApprovedVideo=(id:string)=>setBlockedVideos(prev=>prev.includes(id)?prev.filter(v=>v!==id):[...prev,id])
  const value:SharedState={site,categoryInfo:catalog.categoryInfo,videos:allVideos,shorts:catalog.shorts,categories:catalog.categories,addCustomVideo,removeCustomVideo,selected,setSelected,activeNav,setActiveNav,activeCategory,setActiveCategory,age,setAge,search,setSearch,favorites,toggleFavorite,history,addHistory,parentZone,setParentZone,playback,setPlayback,playbackPosition,setPlaybackPosition,completed,setCompleted,parentAge,setParentAge,parentMinutes,setParentMinutes,kidsLock,setKidsLock,screenLocked,setScreenLocked,allowedCategories,toggleAllowedCategory,approvedVideos,toggleApprovedVideo,searchAllowed,setSearchAllowed,ageRestriction,setAgeRestriction,watchedToday:todayTime.seconds,addWatchTime,bonusMinutes:todayTime.bonus,addBonusMinutes}
  useEffect(()=>{
    if(selected&&( !approvedVideos.includes(selected.id) || !allowedCategories.includes(selected.category) || (ageRestriction!=='All'&&selected.age!==ageRestriction))){
      setSelected(null);setCompleted(false);setPlayback('paused')
    }
  },[approvedVideos,allowedCategories,ageRestriction,selected])
  useEffect(()=>{
    if(activeCategory!=='All'&&!allowedCategories.includes(activeCategory)){
      setActiveCategory('All')
    }
  },[allowedCategories,activeCategory])
  return <SharedContext.Provider value={value}><div className={`app-root ${device}`}><AppShell device={device}/>{screenLocked&&!selected&&<div className="screen-lock-page"><PinPad mode="check" title="Screen locked by a parent" onDone={()=>setScreenLocked(false)}/></div>}</div></SharedContext.Provider>
}
