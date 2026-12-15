import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Compass, FlaskConical, Heart, History,
  Home, Maximize2, Menu, Microscope, Music2, Palette, PawPrint, Play, Search,
  ShieldCheck, Sparkles, Trophy, UserRound, X, BookOpen, Calculator,
  Dices, Moon, Telescope, Clapperboard, ChevronUp, ChevronDown
} from 'lucide-react'

type Age = '3-5' | '6-8' | '9-12'
type Source = 'youtube' | 'instagram'
type Short = { id:string; title:string; channel:string; category:string; age:Age }
type Video = { id:string; title:string; channel:string; duration:string; category:string; age:Age; thumbnail:string; description:string; source?:Source; via?:string; custom?:boolean }

type SharedState = {
  videos:Video[]
  shorts:Short[]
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

const categories = ['Educational','Mathematics','Science','English','Reading','Animals','Nature','Space','History','Geography','Cartoons','Funny','Music','Nursery Rhymes','Bedtime','Fairy Tales','Drawing','Arts & Crafts','DIY','Cooking','Sports','Dance','Technology','Wellbeing']

const yt=(id:string)=>`https://i.ytimg.com/vi/${id}/hqdefault.jpg`
// Every ID below was verified against YouTube oEmbed (exists + embeddable).
const builtInVideos: Video[] = ([
  {id:'PRwOBRpCxdY',title:'What Animals Live in the Rainforest?',channel:'Twinkl Educational',duration:'3:43',category:'Animals',age:'6-8',description:'Explore the incredible creatures that live in our rainforests.'},
  {id:'7S7fO7I3mRQ',title:'Learn to Count from 1 to 100!',channel:'Numberblocks',duration:'2:03:41',category:'Mathematics',age:'3-5',description:'Join the Numberblocks for a bright and bouncy counting adventure.'},
  {id:'UQjT5uKp2hg',title:'Why Are There Seasons?',channel:'SciShow Kids',duration:'2:20',category:'Science',age:'6-8',description:'Discover how Earth’s tilt gives us different seasons.'},
  {id:'Y7QvqbwRjLQ',title:'What Makes a Good Story?',channel:'BBC Learning English',duration:'6:17',category:'Reading',age:'9-12',description:'Learn how characters, conflict and choice shape a memorable story.'},
  {id:'ChqnN3cKzXQ',title:'ABC Phonics Chant for Children',channel:'Tora the Teacher',duration:'4:23',category:'English',age:'3-5',description:'Make letter sounds and build your earliest reading skills.'},
  {id:'VNNvCNOh_Bg',title:'Dinosaurs | The Dr. Binocs Show',channel:'Peekaboo Kidz',duration:'3:27',category:'History',age:'6-8',description:'Travel back in time and meet amazing prehistoric creatures.'},
  {id:'ncORPosDrjI',title:'The Water Cycle | The Dr. Binocs Show',channel:'Peekaboo Kidz',duration:'3:08',category:'Nature',age:'6-8',description:'Follow a drop of water as it travels through the world.'},
  {id:'w36yxLgwUOc',title:'Our Solar System | The Dr. Binocs Show',channel:'Peekaboo Kidz',duration:'4:22',category:'Space',age:'9-12',description:'Tour the planets, moons and wonders of our solar system.'},
  {id:'K6DSMZ8b3LE',title:'Seven Continents Song',channel:'Hopscotch Songs',duration:'2:02',category:'Geography',age:'3-5',description:'Sing along while learning the names of Earth’s continents.'},
  {id:'KWSFYpdbar4',title:'Jellyfish for Kids',channel:'Learn Bright',duration:'7:05',category:'Animals',age:'6-8',description:'Glide through the ocean and discover dazzling jellyfish.'},
  {id:'t6wv0LXYQr4',title:'How to Draw a Baby Tiger',channel:'Art for Kids Hub',duration:'9:32',category:'Drawing',age:'6-8',description:'Follow easy steps to draw a friendly big cat.'},
  {id:'0hThMoHB88w',title:'Paper Rockets – STEM Activity',channel:'Science Buddies',duration:'1:42',category:'DIY',age:'9-12',description:'Create a simple paper rocket and learn about forces.'},
  {id:'XqZsoesa55w',title:'Baby Shark Dance',channel:'Pinkfong',duration:'2:16',category:'Music',age:'3-5',description:'A cheerful dance and music video for little movers.'},
  {id:'9UasekNr8KI',title:'The Wheels on the Bus',channel:'Super Simple Songs',duration:'2:36',category:'Nursery Rhymes',age:'3-5',description:'Sing and move along with a classic nursery rhyme.'},
  {id:'Zu5EOcd-L4U',title:'Milo the Sleepy Mouse',channel:'Snuggle',duration:'23:58',category:'Bedtime',age:'3-5',description:'A calm bedtime tale to help little explorers wind down.'},
  {id:'-gdcgnSrUvU',title:'The Three Little Pigs',channel:'Fairy Tales and Stories for Kids',duration:'7:01',category:'Fairy Tales',age:'6-8',description:'Retelling a classic tale with smart lessons about planning.'},
  {id:'9vdO2Qm7q1w',title:'Make Your Own Cardboard Castle',channel:'Kidspot',duration:'0:51',category:'Arts & Crafts',age:'9-12',description:'Turn everyday cardboard into a bright fantasy castle.'},
  {id:'WsWhi2oxl4E',title:'Quick Frozen Fruit Snack',channel:'Lisa Nguyen',duration:'0:21',category:'Cooking',age:'6-8',description:'Create a colorful fruit snack with a grown-up.'},
  {id:'skSbg1IGup8',title:'Morning Kids Workout',channel:'Little Sports',duration:'15:41',category:'Sports',age:'6-8',description:'Stretch, hop and move through a playful morning routine.'},
  {id:'BQ9q4U2P3ig',title:'Banana Banana Meatball Dance',channel:'GoNoodle',duration:'3:09',category:'Dance',age:'3-5',description:'Get moving with a simple, joyful dance-along.'},
  {id:'lpeyoRSpMNg',title:'What Is Coding?',channel:'Scratch Garden',duration:'3:19',category:'Technology',age:'9-12',description:'A friendly introduction to instructions, logic and coding.'},
  {id:'LvWjMWnLfww',title:'The Feelings Song with Elmo',channel:'Sesame Street',duration:'1:47',category:'Wellbeing',age:'3-5',description:'Learn to recognize big feelings and healthy ways to talk about them.'},
  {id:'MEpTX_EujRs',title:'Famous Inventions for Kids!',channel:'Vooks',duration:'8:53',category:'Educational',age:'9-12',description:'Test your knowledge of clever inventions and inventors.'},
  {id:'qEGx2PWNs1k',title:'Fun Riddles for Smart Kids',channel:'Quiz Dino',duration:'32:46',category:'Funny',age:'9-12',description:'Try these short riddles and train your creative thinking.'}
] as Omit<Video,'thumbnail'>[]).map(v=>({...v,thumbnail:yt(v.id),source:'youtube' as const}))

// Picked from https://kidvideo.org/ — that site lists YouTube videos, so these play through
// YouTube's embedded player like the rest. IDs checked with YouTube oEmbed on 2026-12-15.
const kidVideoPicks: Video[] = ([
  {id:'vXIz152zx6E',title:'Wiggle, Bounce, and Shake! Dance Compilation',channel:'Danny Go!',duration:'20:14',category:'Dance',age:'3-5',description:'Get moving with a big compilation of Danny Go! dance songs.'},
  {id:'UqrHmWbQvYM',title:'The Floor Is Lava 2: Into the Volcano!',channel:'Danny Go!',duration:'3:49',category:'Sports',age:'6-8',description:'A brain-break game: jump, freeze and keep off the lava!'},
  {id:'elk5PpYyF-M',title:'Brand New Day! Good Morning Wake Up Dance',channel:'Danny Go!',duration:'3:00',category:'Dance',age:'3-5',description:'A cheerful wake-up dance to start the day.'},
  {id:'ufnagMewn4E',title:'Spooky Spiders Everywhere! Floor is Lava Game',channel:'Danny Go!',duration:'4:19',category:'Sports',age:'6-8',description:'A Halloween brain break full of jumping and dodging.'},
  {id:'Av_U0SP2aBI',title:"Danny's Sleigh Ride Adventure! Christmas Brain Break",channel:'Danny Go!',duration:'4:04',category:'Dance',age:'3-5',description:'Ride the sleigh and dance through a snowy adventure.'},
  {id:'6qs0gGxb_Ms',title:'Santa Freeze Dance!',channel:'Danny Go!',duration:'3:29',category:'Dance',age:'3-5',description:'Dance, then freeze like a snowman when the music stops!'},
  {id:'oyh7S8H4r4Y',title:'Sick Song + More Nursery Rhymes',channel:'CoComelon',duration:'32:45',category:'Nursery Rhymes',age:'3-5',description:'Sing along with JJ and friends in classic nursery rhymes.'},
  {id:'IRWp-q4em_0',title:'Johny Johny Yes Papa! Sign Language for Kids',channel:'CoComelon with ASL',duration:'1:06:12',category:'English',age:'3-5',description:'Learn simple sign language while singing favourite songs.'},
  {id:'W-P8UvOwvrY',title:'Rock-A-Bye Baby + More Nursery Rhymes',channel:'CoComelon',duration:'36:27',category:'Bedtime',age:'3-5',description:'Gentle nursery rhymes for a calm wind-down.'},
  {id:'020g-0hhCAU',title:'Baby Shark (CoComelon)',channel:'CoComelon',duration:'2:25',category:'Nursery Rhymes',age:'3-5',description:'Doo doo doo! The Baby Shark song with CoComelon.'},
  {id:'3Ow2-H3KnRc',title:'Candy Town - Kids Song',channel:'Kids Diana Show',duration:'2:19',category:'Music',age:'3-5',description:'A sweet sing-along song with Diana and Roma.'},
  {id:'t6q-_1rRuz4',title:'Golden - Lyric Music Video Cover',channel:'The Fun Squad',duration:'3:50',category:'Music',age:'6-8',description:'A family-friendly lyric video cover to sing along with.'},
  {id:'p1KcY_hCeFY',title:"Oliver's Best 1 Hour of Fun Videos",channel:'Diana and Roma EN',duration:'1:01:57',category:'Funny',age:'3-5',description:'An hour of playful adventures with Oliver.'},
] as Omit<Video,'thumbnail'>[]).map(v=>({...v,thumbnail:yt(v.id),source:'youtube' as const,via:'KidVideo.org'}))

const videos: Video[] = [...builtInVideos,...kidVideoPicks]

// YouTube Shorts from kids' channels (each checked with YouTube oEmbed: exists, embeddable, vertical).
const shortsList: Short[] = [
  {id:'n3k51_yt6D8',title:'The Lightning Capital of the World',channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'jSMGkm1oMAo',title:'Maiasaura: A Good Dinosaur Mom!',channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'WBrKpFCluKI',title:"The World's Biggest Hailstone",channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'cQ8AksGhtE0',title:'Why do they put salt on sidewalks in winter?',channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'uD7GygtPK1c',title:"Platybelodon: Elephants' Ancient Cousin",channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'0FwHdjOEIpY',title:'The Amazing Elephant Seal',channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'CTgJJqGCG8Q',title:'Deep Sea Scientists Discover an Ocean Floor Void',channel:'Scratch Garden',category:'Science',age:'6-8'},
  {id:'GJuO4MzYrtI',title:'Thank You Teachers!',channel:'SciShow Kids',category:'Science',age:'6-8'},
  {id:'iNNdgnAAePQ',title:"Ten's Top Ten!",channel:'Numberblocks',category:'Mathematics',age:'3-5'},
  {id:'4LZol-EMywE',title:'Now You See Us',channel:'Numberblocks',category:'Mathematics',age:'3-5'},
  {id:'Jti_Px5Kxk4',title:'How Many Numberblob Baubles Can You Count?',channel:'Numberblocks',category:'Mathematics',age:'3-5'},
  {id:'X_jvrH6khls',title:'How Many Sleeps Until Christmas?',channel:'Numberblocks',category:'Mathematics',age:'3-5'},
  {id:'VWMINlOKbl0',title:'The Snowy Legend of Big Tum',channel:'Numberblocks',category:'Mathematics',age:'3-5'},
  {id:'6Ri91CJZqqI',title:'On the Twelfth Day of Christmas',channel:'Numberblocks',category:'Mathematics',age:'3-5'},
  {id:'_p-dcmGWk08',title:'Money Math Made Easy: Puppy Quarter Counter',channel:'Scratch Garden',category:'Mathematics',age:'6-8'},
  {id:'6lYiZaOUHmc',title:"Let's Stop Being Afraid of Math Mistakes!",channel:'Scratch Garden',category:'Mathematics',age:'6-8'},
  {id:'h_Bgbr2HbM4',title:'Learn Long O Vowel Sounds',channel:'Scratch Garden',category:'English',age:'6-8'},
  {id:'gQ9WePcTOg8',title:'A Pickle and a Backpack: Fun with Digraphs',channel:'Scratch Garden',category:'English',age:'6-8'},
  {id:'TAqTGzvQ59s',title:"Draw Santa's Sleigh of the Future!",channel:'Art for Kids Hub',category:'Drawing',age:'6-8'},
  {id:'pr_QK_B4Y1Q',title:'Draw Your Dream Snow Fort!',channel:'Art for Kids Hub',category:'Drawing',age:'6-8'},
  {id:'EYLaVEYKQ8Y',title:'Birds On A Wire Craft',channel:'Super Simple Songs',category:'Drawing',age:'3-5'},
  {id:'FHTgOFIh8l8',title:'Your Brain on Art: The Power of Form',channel:'Scratch Garden',category:'Drawing',age:'6-8'},
  {id:'2KfJSgTk1w4',title:'Do Giraffes Wear Shoes?',channel:'Art for Kids Hub',category:'Drawing',age:'6-8'},
  {id:'xAQ_rbdE3mY',title:'A Fish Tank… in a Toilet?',channel:'Art for Kids Hub',category:'Drawing',age:'6-8'},
  {id:'iB2JoKjhOGE',title:'Happy Super Simple Day!',channel:'Super Simple Songs',category:'Music',age:'3-5'},
  {id:'NFP_RP7Jh5c',title:'Head, Shoulders, Knees and Toes: World Cup Edition',channel:'Super Simple Songs',category:'Music',age:'3-5'},
  {id:'p0V1yFG-X_k',title:'Merry Christmas from Santa!',channel:'Super Simple Songs',category:'Music',age:'3-5'},
  {id:'TCOUVbjcARc',title:'Silliness With Santa! Ho ho ho!',channel:'Super Simple Songs',category:'Music',age:'3-5'},
  {id:'KDVZLj_O_uM',title:'Coach Crab Trains a Sea Turtle for the Big Race',channel:'Nat Geo Kids',category:'Animals',age:'6-8'},
  {id:'nwp6GymiO2s',title:'Baby Fox Siblings Getting Their Zoomies Out!',channel:'Nat Geo Kids',category:'Animals',age:'6-8'},
  {id:'1ZlRZaK0aB8',title:'These Creepy Crawlers Glow in the Dark!',channel:'Nat Geo Kids',category:'Animals',age:'6-8'},
  {id:'6O0gqbStyvk',title:'These Monkeys Are Chilling',channel:'Nat Geo Kids',category:'Animals',age:'6-8'},
  {id:'bVmR992NFSM',title:'Bloopers from Weird But True!',channel:'Nat Geo Kids',category:'Animals',age:'6-8'},
]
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
  const [src,setSrc]=useState(shortThumb(short.id))
  const fallback=()=>setSrc(`https://i.ytimg.com/vi/${short.id}/hqdefault.jpg`)
  // a missing vertical thumbnail comes back as a 120x90 grey placeholder, not an error
  return <img src={src} alt={short.title} loading="lazy" onError={fallback} onLoad={e=>{if(e.currentTarget.naturalWidth<=120&&src.includes('oardefault')) fallback()}}/>
}

function ShortsView({device,startId}:{device:'desktop'|'tablet'|'mobile';startId:string|null}){
  const shared=useShared()
  const {addWatchTime}=shared
  const allowed=shared.shorts.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  const allowedKey=allowed.map(v=>v.id).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feed=useMemo(()=>interleaveByCategory(allowed),[allowedKey])
  const [active,setActive]=useState(()=>Math.max(0,feed.findIndex(v=>v.id===startId)))
  const feedRef=useRef<HTMLDivElement>(null)
  const [trayOpen,setTrayOpen]=useState(true)
  const current=feed[Math.min(active,feed.length-1)]
  const timeUp=shared.watchedToday>=(shared.parentMinutes+shared.bonusMinutes)*60

  const goTo=useCallback((index:number,smooth=true)=>{
    const slide=feedRef.current?.children[index] as HTMLElement|undefined
    slide?.scrollIntoView({behavior:smooth?'smooth':'auto',block:'start'})
  },[])
  // open on the short that was tapped
  useEffect(()=>{goTo(Math.max(0,feed.findIndex(v=>v.id===startId)),false)},[startId,feed,goTo])
  // whichever slide fills most of the screen is the one playing
  useEffect(()=>{
    const root=feedRef.current
    if(!root) return
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting&&entry.intersectionRatio>=0.6) setActive(Number((entry.target as HTMLElement).dataset.index))
    },{root,threshold:[0.6]})
    Array.from(root.children).forEach(child=>observer.observe(child))
    return ()=>observer.disconnect()
  },[feed])
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='ArrowDown'){e.preventDefault();goTo(Math.min(active+1,feed.length-1))}
      if(e.key==='ArrowUp'){e.preventDefault();goTo(Math.max(active-1,0))}
    }
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[active,feed.length,goTo])
  // Shorts loop on their own, so time counts while the Shorts screen is open and visible.
  useEffect(()=>{
    if(timeUp) return
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible') addWatchTime(1)},1000)
    return ()=>window.clearInterval(timer)
  },[timeUp,addWatchTime])

  if(!current) return <div className="shorts-view empty"><Clapperboard/><h2>No shorts to show</h2><p>Ask a parent to allow more categories or ages.</p></div>
  const related=feed.filter(v=>v.category===current.category&&v.id!==current.id)
  return <div className={`shorts-view ${device}`}>
    <div className="shorts-feed" ref={feedRef}>
      {feed.map((short,index)=><section className="short-slide" key={short.id} data-index={index}>
        <div className="short-frame">
          {index===active&&!timeUp
            ?<iframe src={`https://www.youtube.com/embed/${short.id}?autoplay=1&loop=1&playlist=${short.id}&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3`} title={short.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>
            :<button className="short-poster" onClick={()=>goTo(index)} aria-label={`Play ${short.title}`}><ShortThumb short={short}/><span><Play fill="white"/></span></button>}
          {index===active&&!timeUp&&related.length>0&&<div className={`short-tray${trayOpen?'':' closed'}`}>
            <div className="short-tray-head"><span className="short-tray-tag">{short.category}</span><strong>More like this</strong><button onClick={()=>setTrayOpen(!trayOpen)} aria-label={trayOpen?'Hide related shorts':'Show related shorts'}>{trayOpen?<ChevronDown/>:<ChevronUp/>}</button></div>
            {trayOpen&&<div className="short-tray-row">{related.map(r=><button key={r.id} onClick={()=>goTo(feed.indexOf(r))}><ShortThumb short={r}/><span>{r.title}</span></button>)}</div>}
          </div>}
          {index===active&&timeUp&&<div className="short-break"><div>☾</div><h2>Time for a break!</h2><p>That's all the watching for today.</p></div>}
        </div>
        <div className="short-info"><span className="short-tag">{short.category}</span><h2>{short.title}</h2><p>{short.channel}</p></div>
      </section>)}
    </div>
    {device!=='mobile'&&<div className="shorts-arrows"><button onClick={()=>goTo(Math.max(active-1,0))} disabled={active===0} aria-label="Previous short"><ChevronUp/></button><button onClick={()=>goTo(Math.min(active+1,feed.length-1))} disabled={active>=feed.length-1} aria-label="Next short"><ChevronDown/></button></div>}
  </div>
}

function ShortsShelf({onOpen}:{onOpen:(id:string)=>void}){
  const shared=useShared()
  const allowed=shared.shorts.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  if(!allowed.length) return null
  return <section className="video-section shorts-shelf"><div className="section-heading"><div><p className="eyebrow">Quick and fun</p><h2><Clapperboard/> Shorts</h2></div><button className="see-all" onClick={()=>onOpen(allowed[0].id)}>Watch shorts <ChevronRight/></button></div><div className="shorts-shelf-row">{interleaveByCategory(allowed).slice(0,10).map(short=><button key={short.id} className="short-card" onClick={()=>onOpen(short.id)}><ShortThumb short={short}/><span className="short-card-tag">{short.category}</span><strong>{short.title}</strong></button>)}</div></section>
}

// Turns a pasted YouTube or Instagram link into a video id + source.
function parseVideoLink(link:string):{source:Source;key:string}|null{
  let url:URL
  try{url=new URL(link.trim().startsWith('http')?link.trim():`https://${link.trim()}`)}catch{return null}
  const host=url.hostname.replace(/^www\.|^m\./,'')
  const parts=url.pathname.split('/').filter(Boolean)
  if(host==='instagram.com'&&['reel','reels','p','tv'].includes(parts[0])&&parts[1]&&/^[\w-]+$/.test(parts[1])) return {source:'instagram',key:parts[1]}
  const ytId=host==='youtu.be'?parts[0]:host.endsWith('youtube.com')?(url.searchParams.get('v')??(['shorts','embed','live'].includes(parts[0])?parts[1]:undefined)):undefined
  if(ytId&&/^[\w-]{11}$/.test(ytId)) return {source:'youtube',key:ytId}
  return null
}
const igCode=(video:Video)=>video.id.replace(/^ig-/,'')

const navItems = [
  ['Home',Home],['Shorts',Clapperboard],['Explore',Compass],['Educational',BookOpen],['Entertainment',Sparkles],['Music',Music2],
  ['Cartoons',Dices],['Science',Microscope],['Stories',Moon],['Arts & Crafts',Palette],['Animals',PawPrint],
  ['Sports',Trophy],['Favorites',Heart],['Watch History',History]
] as const

function Logo(){return <div className="logo"><img src="/kidstube-logo.png" alt="KIDSTube - Learn, Play, Grow" /></div>}

function createThumbnailFallback(category:string,title:string){
  const safeTitle=title.replace(/[<>&"]/g,'').slice(0,28)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7357E8"/><stop offset="1" stop-color="#43B5F5"/></linearGradient></defs><rect width="640" height="360" rx="24" fill="url(#g)"/><circle cx="510" cy="84" r="52" fill="#FFD45C"/><path d="M420 250c70-80 150-70 180-28-48 74-150 91-180 28z" fill="#BDF2CF"/><text x="42" y="86" fill="#fff" font-family="Nunito,Arial" font-size="30" font-weight="800">${category}</text><text x="42" y="300" fill="#fff" font-family="Nunito,Arial" font-size="24" font-weight="700">${safeTitle}</text></svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

// YouTube answers a missing/removed video with HTTP 200 and a grey 120x90 placeholder,
// so onError alone never fires. Treat that size as a failure and walk a fallback chain:
// hqdefault -> mqdefault -> illustrated SVG card (never an empty grey box).
function Thumbnail(props:{video:Video;className?:string}){
  if(props.video.source==='instagram') return <img className={props.className??''} src={createThumbnailFallback('Instagram reel',props.video.title)} alt={props.video.title}/>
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

function AppShell({device}: {device:'desktop'|'tablet'|'mobile'}){
  const shared=useShared()
  const {videos}=shared
  const {selected,setSelected,activeNav,setActiveNav,activeCategory,setActiveCategory,age,setAge,search,setSearch,favorites,toggleFavorite,history,addHistory,parentZone,setParentZone,kidsLock,allowedCategories,approvedVideos,searchAllowed,ageRestriction}=shared
  const [drawer,setDrawer]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  const [shortStart,setShortStart]=useState<string|null>(null)
  const openShorts=(id:string)=>{setShortStart(id);setActiveNav('Shorts');setSearch('')}
  const filtered=useMemo(()=>videos.filter(v=>
    (activeNav!=='Favorites'||favorites.includes(v.id)) &&
    (activeNav!=='Watch History'||history.includes(v.id)) &&
    (activeCategory==='All'||v.category===activeCategory) &&
    (age==='All'||v.age===age) &&
    approvedVideos.includes(v.id) &&
    allowedCategories.includes(v.category) &&
    (ageRestriction==='All'||v.age===ageRestriction) &&
    (!search||v.title.toLowerCase().includes(search.toLowerCase()))
  ),[videos,activeNav,activeCategory,age,search,favorites,history,approvedVideos,allowedCategories,ageRestriction])
  const browseVideos=filtered
  const accessible=videos.filter(v=>approvedVideos.includes(v.id)&&allowedCategories.includes(v.category)&&(ageRestriction==='All'||v.age===ageRestriction))
  const featuredVideo=accessible.find(v=>v.category==='Space')??accessible[0]
  const watched=history.map(id=>accessible.find(v=>v.id===id)).filter((v):v is Video=>Boolean(v))
  const selectVideo=(video:Video)=>{
    if(!approvedVideos.includes(video.id)||!allowedCategories.includes(video.category)) return
    if(ageRestriction!=='All'&&video.age!==ageRestriction) return
    shared.setCompleted(false); shared.setPlayback('playing'); shared.setPlaybackPosition(0); setSelected(video); addHistory(video.id)
  }
  if(selected) return <WatchView device={device} video={selected} selectVideo={selectVideo} onBack={()=>setSelected(null)} favorite={favorites.includes(selected.id)} toggleFavorite={()=>toggleFavorite(selected.id)} />
  const isMobile=device==='mobile', isTablet=device==='tablet'
  return <div className={`app-shell ${device}`}>
    {drawer&&<div className="drawer-backdrop" onClick={()=>setDrawer(false)}><aside className="drawer" onClick={e=>e.stopPropagation()}><div className="drawer-head"><Logo/><button onClick={()=>setDrawer(false)}><X/></button></div><SideNav active={activeNav} setActive={n=>{setActiveNav(n);setDrawer(false)}} setCategory={setActiveCategory}/></aside></div>}
    <header className="topbar">
      {isMobile&&<button className="icon-btn" onClick={()=>setDrawer(true)}><Menu/></button>}
      <Logo/>
      {!isMobile&&<button className="tablet-menu" onClick={()=>setDrawer(true)}><Menu/></button>}
      {searchAllowed&&<div className="searchbox"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="What do you want to learn or watch?"/><button onClick={()=>setSearch('')}><X size={14}/></button></div>}
      {kidsLock&&<div className="safe-lock" role="status"><ShieldCheck/><span>You're in Safe Kids Mode!</span></div>}
      <div className="top-actions">
        {!kidsLock&&<button className="parent-btn" onClick={()=>{setParentZone(true)}}><ShieldCheck/><span>Parent Zone</span></button>}
        {kidsLock&&<button className="parent-btn discreet-parent" onClick={()=>{setParentZone(true)}}><ShieldCheck/><span>Parent</span></button>}
        <button className="icon-btn" onClick={()=>setActiveNav('Favorites')}><Heart/></button>
        <button className="avatar" onClick={()=>setProfileOpen(true)}>A</button>
      </div>
    </header>
    {!isMobile&&<aside className={`sidebar ${isTablet?'collapsed':''}`}><SideNav active={activeNav} setActive={setActiveNav} setCategory={setActiveCategory}/></aside>}
    <main className={`main-content${activeNav==='Shorts'?' shorts-mode':''}`}>
      {activeNav==='Shorts'?<ShortsView key={shortStart??'feed'} device={device} startId={shortStart}/>:(activeNav==='Favorites'||activeNav==='Watch History')?<section className="library-page"><div className="library-hero"><div className="library-mascot">{activeNav==='Favorites'?<Heart/>:<History/>}</div><div><p>{activeNav==='Favorites'?'YOUR SPECIAL COLLECTION':'PICK UP WHERE YOU LEFT OFF'}</p><h1>{activeNav}</h1><span>{activeNav==='Favorites'?'Keep all your favorite discoveries together.':'Your recently watched KIDSTUBE adventures live here.'}</span></div></div><div className="section-heading"><div><p className="eyebrow">{activeNav==='Favorites'?'Saved for you':'Recently watched'}</p><h1>{activeNav==='Favorites'?'Your favorites':'Watch history'}</h1></div></div>{filtered.length?<div className="video-grid">{filtered.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div>:<div className="empty-state library-empty"><div className="empty-illustration">{activeNav==='Favorites'?<Heart/>:<Play/>}</div><h2>{activeNav==='Favorites'?'Build your first favorites list':'Start a new adventure'}</h2><p>{activeNav==='Favorites'?'Tap the heart on any video to save it here.':'Videos you watch will appear here automatically.'}</p><button onClick={()=>setActiveNav('Home')}>Explore videos</button></div>}</section>:<>
        <div className="category-row">{['All',...categories.filter(c=>allowedCategories.includes(c))].map(c=><button key={c} className={activeCategory===c?'active':''} onClick={()=>setActiveCategory(c)}>{c}</button>)}</div>
        <div className="filter-row"><div className="age-filter">{(['All','3-5','6-8','9-12'] as const).map(a=><button key={a} className={age===a?'active':''} onClick={()=>setAge(a)}>{a==='All'?'All ages':a==='3-5'?'3–5':a==='6-8'?'6–8':'9–12'}</button>)}</div></div>
        {activeNav==='Explore'?<ExplorePage videos={videos} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite} setCategory={(category)=>{setActiveCategory(category);setActiveNav(category==='All'?'Home':'Explore')}}/>:
        search||activeCategory!=='All'?<section className="library-page">{search?null:<div className="category-banner"><div className="category-mascot"><Sparkles/></div><div><p>EXPLORE & DISCOVER</p><h1>{activeCategory}</h1><span>Curated KIDSTUBE adventures for curious minds.</span></div><div className="category-stats"><strong>{browseVideos.length}</strong><span>approved videos</span></div></div>}<div className="section-heading"><div><p className="eyebrow">{search?'Search results':'Browse category'}</p><h1>{search||activeCategory}</h1></div></div>{browseVideos.length?<><div className="video-grid">{browseVideos.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div>{search&&!filtered.length&&<div className="suggested-searches"><strong>Try exploring:</strong>{['Animals','Space','Music','Science','Drawing'].map(term=><button key={term} onClick={()=>setSearch(term)}>{term}</button>)}</div>}</>:<div className="empty-state"><Search size={38}/><h2>No videos found</h2><p>Try another search or age group. Here are some videos you can watch:</p><div className="empty-popular">{accessible.slice(0,4).map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div></div>}</section>:<>
          <section className="featured"><div className="featured-art"><div className="planet"></div><div className="rocket"><Telescope/></div><div className="feature-stars">✦　·　✦</div></div><div className="featured-copy"><span className="feature-badge">Featured today</span><h1>Blast off into<br/>space adventures!</h1><p>Explore planets, stars and the wonders above us.</p><button onClick={()=>featuredVideo&&selectVideo(featuredVideo)}><Play fill="white"/> Watch now</button></div></section>
          <ShortsShelf onOpen={openShorts}/>
          <VideoSection title="Continue watching" videos={watched} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Popular videos" videos={[videos[12],videos[13],videos[18],videos[1],videos[19]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Recommended for your age" videos={[videos[1],videos[4],videos[8],videos[13],videos[14]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Educational videos" videos={[videos[2],videos[7],videos[22],videos[3],videos[6]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="From KidVideo.org" videos={accessible.filter(v=>v.via==='KidVideo.org')} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Instagram reels" videos={accessible.filter(v=>v.source==='instagram')} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Added by your parent" videos={accessible.filter(v=>v.custom&&v.source!=='instagram')} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Fun & entertainment" videos={[videos[11],videos[10],videos[20],videos[23],videos[12]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <section className="explore-section"><div className="section-heading"><div><p className="eyebrow">Find something new</p><h2>Explore categories</h2></div></div><div className="category-grid">{[['Science',FlaskConical,'#AEE8FF'],['Mathematics',Calculator,'#FFE7A3'],['Animals',PawPrint,'#BDF2CF'],['Space',Telescope,'#D9C8FF'],['Reading',BookOpen,'#FFD1CC'],['Sports',Trophy,'#C8E9FF']].filter(([name])=>allowedCategories.includes(name as string)).map(([name,Icon,color])=>{const I=Icon as typeof FlaskConical;return <button key={name as string} onClick={()=>{setActiveNav('Explore');setActiveCategory(name as string);setSearch('')}} style={{background:color as string}}><I/><span>{name as string}</span></button>})}</div></section>
        </>}
      </>}
    </main>
    {isMobile&&<nav className="bottom-nav">{[[Home,'Home'],[Clapperboard,'Shorts'],[Compass,'Explore'],[Heart,'Favorites'],[UserRound,'Profile']].map(([Icon,label])=>{const I=Icon as typeof Home;return <button key={label as string} className={activeNav===label?'active':''} onClick={()=>{if(label==='Home'){setActiveNav('Home');setActiveCategory('All');setSearch('')}else if(label==='Shorts'){setShortStart(null);setActiveNav('Shorts')}else if(label==='Favorites')setActiveNav('Favorites');else if(label==='Explore'){setActiveNav('Explore');setActiveCategory('All');setSearch('')}else setProfileOpen(true)}}><I/><span>{label as string}</span></button>})}</nav>}
    {profileOpen&&<div className="modal-backdrop" onClick={()=>setProfileOpen(false)}><section className="profile-modal" onClick={e=>e.stopPropagation()}><button className="profile-close" onClick={()=>setProfileOpen(false)}><X/></button><div className="profile-avatar">A</div><h2>Alex Explorer</h2><p>{kidsLock?'Safe Kids Mode is active':'Curious Learner'}</p><div className="profile-stats"><div><strong>{favorites.length}</strong><span>Favorites</span></div><div><strong>{history.length}</strong><span>Watched</span></div><div><strong>{approvedVideos.length}</strong><span>Approved</span></div></div><button className="profile-action" onClick={()=>{setProfileOpen(false);setActiveNav('Favorites')}}><Heart/> Open favorites</button></section></div>}
    {parentZone&&<ParentZone onClose={()=>setParentZone(false)} device={device}/>}
  </div>
}

function ExplorePage({videos,selectVideo,favorites,toggleFavorite,setCategory}:{videos:Video[];selectVideo:(video:Video)=>void;favorites:string[];toggleFavorite:(id:string)=>void;setCategory:(category:string)=>void}){
  const shared=useShared()
  const accessible=videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  const exploreCategories=['Science','Mathematics','Animals','Space','Reading','Sports','Music','Arts & Crafts','Technology']
  const visibleCategories=exploreCategories.filter(c=>shared.allowedCategories.includes(c))
  return <section className="explore-page">
    <div className="explore-hero"><div><p>DISCOVER SOMETHING NEW</p><h1>Explore your world</h1><span>Hand-picked videos for curious explorers.</span></div><div className="explore-orbit"><Telescope/></div></div>
    <div className="explore-category-grid">{visibleCategories.map((category,index)=><button key={category} className={`explore-category explore-category-${index%3}`} onClick={()=>setCategory(category)}><span>{category}</span><ChevronRight/></button>)}</div>
    <VideoSection title="Explore popular videos" videos={accessible.slice(0,12)} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
  </section>
}

function SideNav({active,setActive,setCategory}:{active:string,setActive:(n:string)=>void,setCategory:(category:string)=>void}){
  const {kidsLock,allowedCategories}=useShared()
  const categoryMap:Record<string,string>={
    Educational:'Educational',Entertainment:'Funny',Science:'Science',Cartoons:'Cartoons',Music:'Music',
    Stories:'Fairy Tales', 'Arts & Crafts':'Arts & Crafts',Animals:'Animals',Sports:'Sports'
  }
  const visible=navItems.filter(([label])=>{
    if(!kidsLock) return true
    if(['Home','Shorts','Explore','Favorites','Watch History'].includes(label)) return true
    const category=categoryMap[label]
    return category?allowedCategories.includes(category):false
  })
  return <nav className="side-nav">{visible.map(([label,Icon])=> <button key={label} className={active===label?'active':''} onClick={()=>{
    setActive(label)
    if(label==='Home'||label==='Shorts'||label==='Explore'||label==='Favorites'||label==='Watch History'){
      setCategory(label==='Explore'?'All':'All')
    }else if(categoryMap[label]) setCategory(categoryMap[label])
  }}><Icon/><span>{label}</span></button>)}</nav>
}

function VideoSection({title,videos,selectVideo,favorites,toggleFavorite}:{title:string,videos:Video[],selectVideo:(v:Video)=>void,favorites:string[],toggleFavorite:(id:string)=>void}){
  const shared=useShared()
  const visible=videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  if(!visible.length) return null
  return <section className="video-section"><div className="section-heading"><div><p className="eyebrow">Made for curious minds</p><h2>{title}</h2></div><button onClick={()=>{const first=visible[0];shared.setActiveCategory(first.category);shared.setActiveNav('Explore');shared.setSearch('')}}>See all <ChevronRight/></button></div><div className="card-row">{visible.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div></section>
}

function VideoCard({video,onSelect,favorite,onFavorite}:{video:Video,onSelect:()=>void,favorite:boolean,onFavorite:()=>void}){return <article className="video-card"><button className="thumb" onClick={onSelect}><Thumbnail video={video}/><span className="duration">{video.duration}</span><span className="play-circle"><Play fill="white"/></span></button><div className="card-info"><button className="card-title" onClick={onSelect}><h3>{video.title}</h3></button><p>{video.channel}</p><div><span>{video.category}</span><span className="age-pill">{video.age} years</span><button className={favorite?'liked':''} onClick={onFavorite}><Heart fill={favorite?'currentColor':'none'}/></button></div></div></article>}

function WatchView({device,video,selectVideo,onBack,favorite,toggleFavorite}:{device:'desktop'|'tablet'|'mobile';video:Video;selectVideo:(v:Video)=>void;onBack:()=>void;favorite:boolean;toggleFavorite:()=>void}){
  const shared=useShared()
  const accessible=shared.videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
  const index=accessible.findIndex(v=>v.id===video.id)
  const move=(delta:number)=>{if(!accessible.length)return;const next=accessible[(Math.max(index,0)+delta+accessible.length)%accessible.length];selectVideo(next)}
  const curated=accessible.filter(v=>v.category===video.category&&v.id!==video.id).concat(accessible.filter(v=>v.category!==video.category&&v.id!==video.id)).slice(0,device==='mobile'?3:5)

  useEffect(()=>{
    const iframe=document.querySelector<HTMLIFrameElement>(`.watch-shell.${device} .player iframe`)
    iframe?.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'kidstube'}),'*')
    iframe?.contentWindow?.postMessage(JSON.stringify({event:'command',func:'addEventListener',args:['onStateChange']}),'*')
  },[device,video.id])

  useEffect(()=>{
    const iframe=document.querySelector<HTMLIFrameElement>(`.watch-shell.${device} .player iframe`)
    if(!iframe?.contentWindow) return
    iframe.contentWindow.postMessage(JSON.stringify({event:'command',func:shared.playback==='playing'?'playVideo':'pauseVideo',args:[]}),'*')
  },[shared.playback,device,video.id])

  useEffect(()=>{
    const receive=(event:MessageEvent)=>{
      let data:any=event.data
      if(typeof data==='string'){try{data=JSON.parse(data)}catch{return}}
      if(data?.event==='onStateChange'){
        if(data.info===0) shared.setCompleted(true)
        if(data.info===1) shared.setPlayback('playing')
        if(data.info===2) shared.setPlayback('paused')
      }
      if(data?.event==='infoDelivery'&&typeof data.info?.currentTime==='number') shared.setPlaybackPosition(data.info.currentTime)
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[shared])

  const limitSeconds=(shared.parentMinutes+shared.bonusMinutes)*60
  const timeUp=shared.watchedToday>=limitSeconds
  const {playback,addWatchTime,setPlayback}=shared
  const isReel=video.source==='instagram'
  useEffect(()=>{
    // Instagram's player cannot report play/pause, so a reel counts while it is on screen.
    if((!isReel&&playback!=='playing')||timeUp) return
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible') addWatchTime(1)},1000)
    return ()=>window.clearInterval(timer)
  },[isReel,playback,timeUp,addWatchTime])
  useEffect(()=>{ if(timeUp&&playback==='playing') setPlayback('paused') },[timeUp,playback,setPlayback])
  const hello=(iframe:HTMLIFrameElement)=>{
    iframe.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'kidstube'}),'*')
    iframe.contentWindow?.postMessage(JSON.stringify({event:'command',func:'addEventListener',args:['onStateChange']}),'*')
    // Start straight away: the play command sent on click arrives before the player has loaded.
    if(playback==='playing') iframe.contentWindow?.postMessage(JSON.stringify({event:'command',func:'playVideo',args:[]}),'*')
  }

  const replay=()=>{
    shared.setCompleted(false)
    shared.setPlaybackPosition(0)
    const iframe=document.querySelector<HTMLIFrameElement>(`.watch-shell.${device} .player iframe`)
    iframe?.contentWindow?.postMessage(JSON.stringify({event:'command',func:'seekTo',args:[0,true]}),'*')
    iframe?.contentWindow?.postMessage(JSON.stringify({event:'command',func:'playVideo',args:[]}),'*')
    shared.setPlayback('playing')
  }
  const backHome=()=>{shared.setSelected(null);shared.setActiveNav('Home');shared.setActiveCategory('All');shared.setSearch('');shared.setCompleted(false);shared.setPlayback('paused');onBack()}
  const explore=()=>{shared.setSelected(null);shared.setActiveNav('Explore');shared.setActiveCategory(video.category);shared.setSearch('');shared.setCompleted(false);shared.setPlayback('paused');onBack()}

  return <div className={`watch-shell ${device}`}><header className="watch-top"><button className="icon-btn" onClick={onBack}><ChevronLeft/></button><Logo/><div className="watch-actions"><button className={favorite?'liked':''} onClick={toggleFavorite}><Heart fill={favorite?'currentColor':'none'}/></button><button onClick={()=>{shared.setSelected(null);shared.setActiveNav('Explore');shared.setActiveCategory('All');shared.setSearch('')}}><Search/></button><button className="avatar" onClick={()=>{shared.setSelected(null);shared.setActiveNav('Favorites')}}>A</button></div></header><main className="watch-content"><section className="watch-main"><div className={`player${isReel?' reel':''}`}>{timeUp?null:isReel?<iframe key={video.id} src={`https://www.instagram.com/reel/${igCode(video)}/embed/`} title={video.title} allow="autoplay; clipboard-write; encrypted-media; picture-in-picture" allowFullScreen/>:<iframe src={`https://www.youtube.com/embed/${video.id}?autoplay=1&rel=0&modestbranding=1&enablejsapi=1&iv_load_policy=3&playsinline=1&fs=1`} title={video.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen onLoad={e=>hello(e.currentTarget)}/>}
    {timeUp&&<div className="completion-screen time-up"><div className="completion-badge">☾</div><p className="completion-kicker">TIME FOR A BREAK</p><h1>That's all the watching for today!</h1><p>You watched {Math.floor(shared.watchedToday/60)} minutes. Go play, read or stretch, and come back tomorrow.</p><div className="completion-actions"><button onClick={backHome}><Home/><span>Back to home</span></button></div></div>}
    {!timeUp&&shared.completed&&<div className="completion-screen"><div className="confetti c1"></div><div className="confetti c2"></div><div className="confetti c3"></div><div className="completion-badge">★</div><p className="completion-kicker">YOU DID IT!</p><h1>Great job! You finished watching!</h1><p>That was an amazing adventure. What do you want to explore next?</p><div className="completion-actions"><button onClick={replay}>↻ <span>Watch again</span></button><button onClick={backHome}><Home/><span>Back to home</span></button><button onClick={explore}><Compass/><span>Explore more</span></button></div><div className="completion-videos">{curated.slice(0,3).map(v=><button key={v.id} onClick={()=>selectVideo(v)}><Thumbnail video={v}/><span>{v.title}</span></button>)}</div></div>}
  </div><div className="watch-title-row"><div><span className="age-pill">{video.age} years</span><h1>{video.title}</h1><p>{video.channel}</p></div><div className="watch-buttons"><button className={favorite?'liked':''} onClick={toggleFavorite}><Heart fill={favorite?'currentColor':'none'}/><span>Favorite</span></button><button onClick={()=>document.querySelector<HTMLIFrameElement>(`.watch-shell.${device} .player iframe`)?.requestFullscreen()}><Maximize2/><span>Fullscreen</span></button></div></div><div className="description"><p>{video.description}</p><div><span>{video.category}</span><span>Age {video.age}</span><span>{isReel?'Instagram':video.via?`YouTube · via ${video.via}`:'YouTube'}</span></div></div><div className="next-controls"><button onClick={()=>move(-1)}><ChevronLeft/> Previous</button><button onClick={()=>move(1)}>Next <ChevronRight/></button></div></section><aside className="related"><h2>Explore next</h2>{curated.map(v=><button className="related-card" key={v.id} onClick={()=>selectVideo(v)}><Thumbnail video={v}/><div><h3>{v.title}</h3><p>{v.channel}</p><span>{v.duration}</span></div></button>)}</aside></main></div>
}

function ParentZone({onClose,device}:{onClose:()=>void;device:'desktop'|'tablet'|'mobile'}){
  const shared=useShared()
  const minutes=shared.parentMinutes,setMinutes=shared.setParentMinutes
  const [videoSearch,setVideoSearch]=useState('')
  const [videoCategory,setVideoCategory]=useState('All')
  const [tab,setTab]=useState<'overview'|'categories'|'videos'|'preferences'>('overview')
  const closeParent=()=>onClose()
  const [link,setLink]=useState('')
  const [newTitle,setNewTitle]=useState('')
  const [newCategory,setNewCategory]=useState(categories[0])
  const [newAge,setNewAge]=useState<Age>('6-8')
  const [addMessage,setAddMessage]=useState('')
  const addVideo=()=>{
    const parsed=parseVideoLink(link)
    if(!parsed){setAddMessage('Paste a YouTube link or an Instagram reel link.');return}
    const id=parsed.source==='instagram'?`ig-${parsed.key}`:parsed.key
    if(shared.videos.some(v=>v.id===id)){setAddMessage('That video is already in KIDSTube.');return}
    const title=newTitle.trim()||(parsed.source==='instagram'?'Instagram reel':'YouTube video')
    shared.addCustomVideo({id,title,channel:parsed.source==='instagram'?'Instagram':'YouTube',duration:parsed.source==='instagram'?'Reel':'',category:newCategory,age:newAge,thumbnail:parsed.source==='youtube'?yt(parsed.key):'',description:`Added by a parent from ${parsed.source==='instagram'?'Instagram':'YouTube'}.`,source:parsed.source,custom:true})
    setLink('');setNewTitle('');setAddMessage(`Added “${title}”.`)
  }
  const managed:Video[]=[...shared.videos,...shared.shorts.map(v=>({...v,duration:'Short',thumbnail:shortThumb(v.id),description:'',via:'YouTube Shorts'}))]
  const filteredManaged=managed.filter(v=>(videoCategory==='All'||v.category===videoCategory)&&v.title.toLowerCase().includes(videoSearch.toLowerCase()))

  return <div className="modal-backdrop" onClick={closeParent}><section className={`parent-modal ${device}`} onClick={e=>e.stopPropagation()}><header><div><ShieldCheck/><div><p>PARENT CONTROLS</p><h2>Parent Zone</h2></div></div><button onClick={closeParent}><X/></button></header><div className="parent-tabs">{[['overview','Overview'],['categories','Categories'],['videos','Approved videos'],['preferences','Preferences']].map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id as any)}>{label}</button>)}</div>
  {tab==='overview'&&<div className="parent-scroll"><div className="parent-section lock-section"><div><ShieldCheck/><div><h3>Kids Lock Mode</h3><p>Keep the child inside approved content.</p></div></div><button className={`toggle ${shared.kidsLock?'on':''}`} onClick={()=>shared.setKidsLock(!shared.kidsLock)}><span/></button></div>{shared.kidsLock&&<div className="safe-lock-preview">You're in Safe Kids Mode!</div>}<div className="parent-section"><h3>Age restrictions</h3><div className="age-options">{(['All','3-5','6-8','9-12'] as const).map(a=><button key={a} className={shared.ageRestriction===a?'active':''} onClick={()=>shared.setAgeRestriction(a)}>{a==='All'?'All ages':a}</button>)}</div></div><div className="parent-section"><h3>Daily screen time</h3><div className="range-row"><span>{minutes} min</span><input type="range" min="15" max="180" step="15" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/></div><p className="section-help">Watched today: {Math.floor(shared.watchedToday/60)} min{shared.bonusMinutes?` (+${shared.bonusMinutes} min added)`:""}. When the limit is reached, KIDSTube shows a break screen.</p><button className="add-time" onClick={()=>shared.addBonusMinutes(15)}>+15 min today</button></div></div>}
  {tab==='categories'&&<div className="parent-scroll"><div className="parent-section"><h3>Manage Allowed Categories</h3><p className="section-help">Choose exactly what appears in the child interface.</p><div className="category-switches">{categories.map(category=><label key={category}><span>{category}</span><input type="checkbox" checked={shared.allowedCategories.includes(category)} onChange={()=>shared.toggleAllowedCategory(category)}/><i/></label>)}</div></div></div>}
  {tab==='videos'&&<div className="parent-scroll"><div className="manage-videos"><div className="add-video"><h3>Add a video</h3><p className="section-help">Paste a YouTube link or an Instagram reel link. Only public videos that allow embedding will play.</p><input value={link} onChange={e=>{setLink(e.target.value);setAddMessage('')}} placeholder="https://www.instagram.com/reel/… or https://youtu.be/…"/><input value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="Title (what your child will see)"/><div className="add-video-row"><select value={newCategory} onChange={e=>setNewCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select><select value={newAge} onChange={e=>setNewAge(e.target.value as Age)}>{(['3-5','6-8','9-12'] as const).map(a=><option key={a} value={a}>Age {a}</option>)}</select><button onClick={addVideo}>Add video</button></div>{addMessage&&<p className="add-message">{addMessage}</p>}</div><h3>Manage Approved Videos</h3><div className="manage-filters"><div className="manage-search"><Search/><input value={videoSearch} onChange={e=>setVideoSearch(e.target.value)} placeholder="Search video titles"/></div><select value={videoCategory} onChange={e=>setVideoCategory(e.target.value)}><option>All</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div><div className="approved-list">{filteredManaged.map(video=><div className="approved-row" key={video.id}><Thumbnail video={video}/><div><strong>{video.title}</strong><span>{video.category} · Age {video.age} · {video.source==='instagram'?'Instagram':video.via??'YouTube'}</span>{video.custom&&<button className="remove-video" onClick={()=>shared.removeCustomVideo(video.id)}>Remove</button>}</div><button className={shared.approvedVideos.includes(video.id)?'approved':'blocked'} onClick={()=>shared.toggleApprovedVideo(video.id)}>{shared.approvedVideos.includes(video.id)?'Approved':'Blocked'}</button></div>)}</div></div></div>}
  {tab==='preferences'&&<div className="parent-scroll"><div className="parent-section"><h3>Search Permissions</h3><div className="permission-row"><span>Allow child search</span><button className={`toggle ${shared.searchAllowed?'on':''}`} onClick={()=>shared.setSearchAllowed(!shared.searchAllowed)}><span/></button></div></div><p className="parent-note">Settings are saved on this device and apply straight away.</p></div>}
  <button className="save-parent" onClick={closeParent}>Save settings</button></section></div>
}

function usePersistent<T>(key:string,initial:T){
  const [value,setValue]=useState<T>(()=>{
    try{const raw=localStorage.getItem('kidstube:'+key);return raw===null?initial:JSON.parse(raw) as T}catch{return initial}
  })
  useEffect(()=>{try{localStorage.setItem('kidstube:'+key,JSON.stringify(value))}catch{/* storage full or blocked */}},[key,value])
  return [value,setValue] as const
}

const today=()=>new Date().toLocaleDateString('en-CA')
const deviceFor=(width:number):'desktop'|'tablet'|'mobile'=>width>=1100?'desktop':width>=700?'tablet':'mobile'

export default function App(){
  const [selected,setSelected]=useState<Video|null>(null)
  const [favorites,setFavorites]=usePersistent<string[]>('favorites',[])
  const [history,setHistory]=usePersistent<string[]>('history',[])
  const [activeNav,setActiveNav]=useState('Home')
  const [activeCategory,setActiveCategory]=useState('All')
  const [age,setAge]=useState<Age|'All'>('All')
  const [search,setSearch]=useState('')
  const [parentZone,setParentZone]=useState(false)
  const [playback,setPlayback]=useState<'playing'|'paused'>('paused')
  const [playbackPosition,setPlaybackPosition]=useState(0)
  const [completed,setCompleted]=useState(false)
  const [parentAge,setParentAge]=usePersistent('parentAge','Curious Learners')
  const [parentMinutes,setParentMinutes]=usePersistent('parentMinutes',60)
  const [kidsLock,setKidsLock]=usePersistent('kidsLock',false)
  const [allowedCategories,setAllowedCategories]=usePersistent<string[]>('allowedCategories',categories)
  const [customVideos,setCustomVideos]=usePersistent<Video[]>('customVideos',[])
  const allVideos=useMemo(()=>[...videos,...customVideos],[customVideos])
  // Store what the parent blocked, so videos added later are approved by default.
  const [blockedVideos,setBlockedVideos]=usePersistent<string[]>('blockedVideos',[])
  const approvedVideos=useMemo(()=>[...allVideos,...shortsList].filter(v=>!blockedVideos.includes(v.id)).map(v=>v.id),[allVideos,blockedVideos])
  const addCustomVideo=(video:Video)=>setCustomVideos(prev=>[video,...prev])
  const removeCustomVideo=(id:string)=>{setCustomVideos(prev=>prev.filter(v=>v.id!==id));setBlockedVideos(prev=>prev.filter(v=>v!==id))}
  const [searchAllowed,setSearchAllowed]=usePersistent('searchAllowed',true)
  const [ageRestriction,setAgeRestriction]=usePersistent<'All'|'3-5'|'6-8'|'9-12'>('ageRestriction','All')
  const [screenTime,setScreenTime]=usePersistent('screenTime',{day:today(),seconds:0,bonus:0})
  const [device,setDevice]=useState(()=>deviceFor(window.innerWidth))
  useEffect(()=>{
    const onResize=()=>setDevice(deviceFor(window.innerWidth))
    window.addEventListener('resize',onResize)
    return ()=>window.removeEventListener('resize',onResize)
  },[])
  const todayTime=screenTime.day===today()?screenTime:{day:today(),seconds:0,bonus:0}
  const addWatchTime=useCallback((seconds:number)=>setScreenTime(prev=>prev.day===today()?{...prev,seconds:prev.seconds+seconds}:{day:today(),seconds,bonus:0}),[setScreenTime])
  const addBonusMinutes=useCallback((minutes:number)=>setScreenTime(prev=>prev.day===today()?{...prev,bonus:prev.bonus+minutes}:{day:today(),seconds:0,bonus:minutes}),[setScreenTime])
  const toggleFavorite=(id:string)=>setFavorites(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])
  const addHistory=(id:string)=>setHistory(prev=>[id,...prev.filter(x=>x!==id)].slice(0,12))
  const toggleAllowedCategory=(category:string)=>setAllowedCategories(prev=>prev.includes(category)?prev.filter(c=>c!==category):[...prev,category])
  const toggleApprovedVideo=(id:string)=>setBlockedVideos(prev=>prev.includes(id)?prev.filter(v=>v!==id):[...prev,id])
  const value:SharedState={videos:allVideos,shorts:shortsList,addCustomVideo,removeCustomVideo,selected,setSelected,activeNav,setActiveNav,activeCategory,setActiveCategory,age,setAge,search,setSearch,favorites,toggleFavorite,history,addHistory,parentZone,setParentZone,playback,setPlayback,playbackPosition,setPlaybackPosition,completed,setCompleted,parentAge,setParentAge,parentMinutes,setParentMinutes,kidsLock,setKidsLock,allowedCategories,toggleAllowedCategory,approvedVideos,toggleApprovedVideo,searchAllowed,setSearchAllowed,ageRestriction,setAgeRestriction,watchedToday:todayTime.seconds,addWatchTime,bonusMinutes:todayTime.bonus,addBonusMinutes}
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
  return <SharedContext.Provider value={value}><div className={`app-root ${device}`}><AppShell device={device}/></div></SharedContext.Provider>
}
