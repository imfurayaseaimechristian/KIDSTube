import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft, ChevronRight, Compass, FlaskConical, Heart, History,
  Home, Maximize2, Menu, Microscope, Music2, Palette, PawPrint, Play, Search,
  ShieldCheck, Sparkles, Trophy, UserRound, X, BookOpen, Calculator,
  Dices, Moon, Telescope
} from 'lucide-react'

type Age = '3-5' | '6-8' | '9-12'
type Video = { id:string; title:string; channel:string; duration:string; category:string; age:Age; thumbnail:string; description:string }

type SharedState = {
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
  parentPassword:string
  setParentPassword:(value:string)=>void
  parentVerified:boolean
  setParentVerified:(value:boolean)=>void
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
const videos: Video[] = ([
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
] as Omit<Video,'thumbnail'>[]).map(v=>({...v,thumbnail:yt(v.id)}))

const navItems = [
  ['Home',Home],['Explore',Compass],['Educational',BookOpen],['Entertainment',Sparkles],['Music',Music2],
  ['Cartoons',Dices],['Science',Microscope],['Stories',Moon],['Arts & Crafts',Palette],['Animals',PawPrint],
  ['Sports',Trophy],['Favorites',Heart],['Watch History',History]
] as const

function Logo(){return <div className="logo"><div className="logo-mark"><Play fill="white" size={18}/></div><span>KIDS<span>Tube</span></span></div>}

function createThumbnailFallback(category:string,title:string){
  const safeTitle=title.replace(/[<>&"]/g,'').slice(0,28)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7357E8"/><stop offset="1" stop-color="#43B5F5"/></linearGradient></defs><rect width="640" height="360" rx="24" fill="url(#g)"/><circle cx="510" cy="84" r="52" fill="#FFD45C"/><path d="M420 250c70-80 150-70 180-28-48 74-150 91-180 28z" fill="#BDF2CF"/><text x="42" y="86" fill="#fff" font-family="Nunito,Arial" font-size="30" font-weight="800">${category}</text><text x="42" y="300" fill="#fff" font-family="Nunito,Arial" font-size="24" font-weight="700">${safeTitle}</text></svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

// YouTube answers a missing/removed video with HTTP 200 and a grey 120x90 placeholder,
// so onError alone never fires. Treat that size as a failure and walk a fallback chain:
// hqdefault -> mqdefault -> illustrated SVG card (never an empty grey box).
function Thumbnail({video,className=''}:{video:Video;className?:string}){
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
  const {selected,setSelected,activeNav,setActiveNav,activeCategory,setActiveCategory,age,setAge,search,setSearch,favorites,toggleFavorite,history,addHistory,parentZone,setParentZone,kidsLock,allowedCategories,approvedVideos,searchAllowed,ageRestriction}=shared
  const [drawer,setDrawer]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  const filtered=useMemo(()=>videos.filter(v=>
    (activeNav!=='Favorites'||favorites.includes(v.id)) &&
    (activeNav!=='Watch History'||history.includes(v.id)) &&
    (activeCategory==='All'||v.category===activeCategory) &&
    (age==='All'||v.age===age) &&
    approvedVideos.includes(v.id) &&
    allowedCategories.includes(v.category) &&
    (ageRestriction==='All'||v.age===ageRestriction) &&
    (!search||v.title.toLowerCase().includes(search.toLowerCase()))
  ),[activeNav,activeCategory,age,search,favorites,history,approvedVideos,allowedCategories,ageRestriction])
  const categoryIndex=Math.max(0,categories.indexOf(activeCategory))
  const browseVideos=filtered.length?filtered:(activeCategory==='All'?videos:videos.slice(categoryIndex,categoryIndex+6).concat(videos.slice(0,Math.max(0,6-(videos.length-categoryIndex)))).slice(0,6))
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
      {!isMobile&&<Logo/>}{!isMobile&&<button className="tablet-menu" onClick={()=>setDrawer(true)}><Menu/></button>}
      {searchAllowed&&<div className="searchbox"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="What do you want to learn or watch?"/><button onClick={()=>setSearch('')}><X size={14}/></button></div>}
      {kidsLock&&<div className="safe-lock" role="status"><ShieldCheck/><span>You're in Safe Kids Mode!</span></div>}
      <div className="top-actions">
        {!kidsLock&&<button className="parent-btn" onClick={()=>{shared.setParentVerified(false);setParentZone(true)}}><ShieldCheck/><span>Parent Zone</span></button>}
        {kidsLock&&device==='desktop'&&<button className="parent-btn discreet-parent" onClick={()=>{shared.setParentVerified(false);setParentZone(true)}}><ShieldCheck/><span>Parent</span></button>}
        <button className="icon-btn" onClick={()=>setActiveNav('Favorites')}><Heart/></button>
        <button className="avatar" onClick={()=>setProfileOpen(true)}>A</button>
      </div>
    </header>
    {!isMobile&&<aside className={`sidebar ${isTablet?'collapsed':''}`}><SideNav active={activeNav} setActive={setActiveNav} setCategory={setActiveCategory}/></aside>}
    <main className="main-content">
      {(activeNav==='Favorites'||activeNav==='Watch History')?<section className="library-page"><div className="library-hero"><div className="library-mascot">{activeNav==='Favorites'?<Heart/>:<History/>}</div><div><p>{activeNav==='Favorites'?'YOUR SPECIAL COLLECTION':'PICK UP WHERE YOU LEFT OFF'}</p><h1>{activeNav}</h1><span>{activeNav==='Favorites'?'Keep all your favorite discoveries together.':'Your recently watched KIDSTUBE adventures live here.'}</span></div></div><div className="section-heading"><div><p className="eyebrow">{activeNav==='Favorites'?'Saved for you':'Recently watched'}</p><h1>{activeNav==='Favorites'?'Your favorites':'Watch history'}</h1></div></div>{filtered.length?<div className="video-grid">{filtered.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div>:<div className="empty-state library-empty"><div className="empty-illustration">{activeNav==='Favorites'?<Heart/>:<Play/>}</div><h2>{activeNav==='Favorites'?'Build your first favorites list':'Start a new adventure'}</h2><p>{activeNav==='Favorites'?'Tap the heart on any video to save it here.':'Videos you watch will appear here automatically.'}</p><button onClick={()=>setActiveNav('Home')}>Explore videos</button></div>}</section>:<>
        <div className="category-row">{['All',...categories.filter(c=>allowedCategories.includes(c))].map(c=><button key={c} className={activeCategory===c?'active':''} onClick={()=>setActiveCategory(c)}>{c}</button>)}</div>
        <div className="filter-row"><div className="age-filter">{(['All','3-5','6-8','9-12'] as const).map(a=><button key={a} className={age===a?'active':''} onClick={()=>setAge(a)}>{a==='All'?'All ages':a==='3-5'?'3–5':a==='6-8'?'6–8':'9–12'}</button>)}</div></div>
        {activeNav==='Explore'?<ExplorePage videos={videos} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite} setCategory={(category)=>{setActiveCategory(category);setActiveNav(category==='All'?'Home':'Explore')}}/>:
        search||activeCategory!=='All'?<section className="library-page">{search?null:<div className="category-banner"><div className="category-mascot"><Sparkles/></div><div><p>EXPLORE & DISCOVER</p><h1>{activeCategory}</h1><span>Curated KIDSTUBE adventures for curious minds.</span></div><div className="category-stats"><strong>{browseVideos.length}</strong><span>approved videos</span></div></div>}<div className="section-heading"><div><p className="eyebrow">{search?'Search results':'Browse category'}</p><h1>{search||activeCategory}</h1></div></div>{browseVideos.length?<><div className="video-grid">{browseVideos.map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div>{search&&!filtered.length&&<div className="suggested-searches"><strong>Try exploring:</strong>{['Animals','Space','Music','Science','Drawing'].map(term=><button key={term} onClick={()=>setSearch(term)}>{term}</button>)}</div>}</>:<div className="empty-state"><Search size={38}/><h2>No videos found</h2><p>Try another search or age group. Showing popular videos instead.</p><div className="empty-popular">{videos.slice(0,4).map(v=><VideoCard key={v.id} video={v} onSelect={()=>selectVideo(v)} favorite={favorites.includes(v.id)} onFavorite={()=>toggleFavorite(v.id)}/>)}</div></div>}</section>:<>
          <section className="featured"><div className="featured-art"><div className="planet"></div><div className="rocket"><Telescope/></div><div className="feature-stars">✦　·　✦</div></div><div className="featured-copy"><span className="feature-badge">Featured today</span><h1>Blast off into<br/>space adventures!</h1><p>Explore planets, stars and the wonders above us.</p><button onClick={()=>selectVideo(videos[7])}><Play fill="white"/> Watch now</button></div></section>
          <VideoSection title="Continue watching" videos={[videos[0],videos[2],videos[9],videos[10],videos[5]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Popular videos" videos={[videos[12],videos[13],videos[18],videos[1],videos[19]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Recommended for your age" videos={[videos[1],videos[4],videos[8],videos[13],videos[14]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Educational videos" videos={[videos[2],videos[7],videos[22],videos[3],videos[6]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <VideoSection title="Fun & entertainment" videos={[videos[11],videos[10],videos[20],videos[23],videos[12]]} selectVideo={selectVideo} favorites={favorites} toggleFavorite={toggleFavorite}/>
          <section className="explore-section"><div className="section-heading"><div><p className="eyebrow">Find something new</p><h2>Explore categories</h2></div></div><div className="category-grid">{[['Science',FlaskConical,'#AEE8FF'],['Mathematics',Calculator,'#FFE7A3'],['Animals',PawPrint,'#BDF2CF'],['Space',Telescope,'#D9C8FF'],['Reading',BookOpen,'#FFD1CC'],['Sports',Trophy,'#C8E9FF']].filter(([name])=>allowedCategories.includes(name as string)).map(([name,Icon,color])=>{const I=Icon as typeof FlaskConical;return <button key={name as string} onClick={()=>{setActiveNav('Explore');setActiveCategory(name as string);setSearch('')}} style={{background:color as string}}><I/><span>{name as string}</span></button>})}</div></section>
        </>}
      </>}
    </main>
    {isMobile&&<nav className="bottom-nav">{[[Home,'Home'],[Compass,'Explore'],[Heart,'Favorites'],[UserRound,'Profile']].map(([Icon,label])=>{const I=Icon as typeof Home;return <button key={label as string} className={activeNav===label?'active':''} onClick={()=>{if(label==='Home'){setActiveNav('Home');setActiveCategory('All');setSearch('')}else if(label==='Favorites')setActiveNav('Favorites');else if(label==='Explore'){setActiveNav('Explore');setActiveCategory('All');setSearch('')}else setProfileOpen(true)}}><I/><span>{label as string}</span></button>})}</nav>}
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
    if(['Home','Explore','Favorites','Watch History'].includes(label)) return true
    const category=categoryMap[label]
    return category?allowedCategories.includes(category):false
  })
  return <nav className="side-nav">{visible.map(([label,Icon])=> <button key={label} className={active===label?'active':''} onClick={()=>{
    setActive(label)
    if(label==='Home'||label==='Explore'||label==='Favorites'||label==='Watch History'){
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
  const accessible=videos.filter(v=>shared.approvedVideos.includes(v.id)&&shared.allowedCategories.includes(v.category)&&(shared.ageRestriction==='All'||v.age===shared.ageRestriction))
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

  return <div className={`watch-shell ${device}`}><header className="watch-top"><button className="icon-btn" onClick={onBack}><ChevronLeft/></button><Logo/><div className="watch-actions"><button className={favorite?'liked':''} onClick={toggleFavorite}><Heart fill={favorite?'currentColor':'none'}/></button><button onClick={()=>{shared.setSelected(null);shared.setActiveNav('Explore');shared.setActiveCategory('All');shared.setSearch('')}}><Search/></button><button className="avatar" onClick={()=>{shared.setSelected(null);shared.setActiveNav('Favorites')}}>A</button></div></header><main className="watch-content"><section className="watch-main"><div className="player"><iframe src={`https://www.youtube.com/embed/${video.id}?rel=0&modestbranding=1&enablejsapi=1&iv_load_policy=3&playsinline=1&fs=1`} title={video.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>
    {shared.completed&&<div className="completion-screen"><div className="confetti c1"></div><div className="confetti c2"></div><div className="confetti c3"></div><div className="completion-badge">★</div><p className="completion-kicker">YOU DID IT!</p><h1>Great job! You finished watching!</h1><p>That was an amazing adventure. What do you want to explore next?</p><div className="completion-actions"><button onClick={replay}>↻ <span>Watch again</span></button><button onClick={backHome}><Home/><span>Back to home</span></button><button onClick={explore}><Compass/><span>Explore more</span></button></div><div className="completion-videos">{curated.slice(0,3).map(v=><button key={v.id} onClick={()=>selectVideo(v)}><Thumbnail video={v}/><span>{v.title}</span></button>)}</div></div>}
  </div><div className="watch-title-row"><div><span className="age-pill">{video.age} years</span><h1>{video.title}</h1><p>{video.channel}</p></div><div className="watch-buttons"><button className={favorite?'liked':''} onClick={toggleFavorite}><Heart fill={favorite?'currentColor':'none'}/><span>Favorite</span></button><button onClick={()=>document.querySelector<HTMLIFrameElement>(`.watch-shell.${device} .player iframe`)?.requestFullscreen()}><Maximize2/><span>Fullscreen</span></button></div></div><div className="description"><p>{video.description}</p><div><span>{video.category}</span><span>Age {video.age}</span></div></div><div className="next-controls"><button onClick={()=>move(-1)}><ChevronLeft/> Previous</button><button onClick={()=>move(1)}>Next <ChevronRight/></button></div></section><aside className="related"><h2>Explore next</h2>{curated.map(v=><button className="related-card" key={v.id} onClick={()=>selectVideo(v)}><Thumbnail video={v}/><div><h3>{v.title}</h3><p>{v.channel}</p><span>{v.duration}</span></div></button>)}</aside></main></div>
}

function ParentZone({onClose,device}:{onClose:()=>void;device:'desktop'|'tablet'|'mobile'}){
  const shared=useShared()
  const minutes=shared.parentMinutes,setMinutes=shared.setParentMinutes
  const [pin,setPin]=useState('')
  const [newPin,setNewPin]=useState('')
  const [pinError,setPinError]=useState(false)
  const [videoSearch,setVideoSearch]=useState('')
  const [videoCategory,setVideoCategory]=useState('All')
  const [tab,setTab]=useState<'overview'|'categories'|'videos'|'preferences'>('overview')
  const closeParent=()=>{shared.setParentVerified(false);onClose()}
  const verify=()=>{
    if(pin===shared.parentPassword){shared.setParentVerified(true);setPinError(false)}
    else setPinError(true)
  }
  const keypad=(digit:string)=>setPin(p=> (p.length<4?p+digit:p))
  const filteredManaged=videos.filter(v=>(videoCategory==='All'||v.category===videoCategory)&&v.title.toLowerCase().includes(videoSearch.toLowerCase()))

  if(!shared.parentVerified){
    return <div className="modal-backdrop" onClick={closeParent}><section className={`parent-modal parent-lock ${device}`} onClick={e=>e.stopPropagation()}><header><div><ShieldCheck/><div><p>GROWN-UPS ONLY</p><h2>Parent verification</h2></div></div><button onClick={closeParent}><X/></button></header><div className="pin-auth"><div className="pin-art"><ShieldCheck/></div><h3>Enter your 4-digit PIN</h3><div className="pin-dots">{[0,1,2,3].map(i=><span key={i} className={pin[i]?'filled':''}/>)}</div>{pinError&&<p className="pin-error">Incorrect PIN. Please try again.</p>}<div className="numeric-keypad">{['1','2','3','4','5','6','7','8','9','C','0','←'].map(key=><button key={key} onClick={()=>key==='C'?setPin(''):key==='←'?setPin(p=>p.slice(0,-1)):keypad(key)}>{key}</button>)}</div><button className="unlock-button" onClick={verify}>Unlock Parent Zone</button></div></section></div>
  }
  return <div className="modal-backdrop" onClick={closeParent}><section className={`parent-modal ${device}`} onClick={e=>e.stopPropagation()}><header><div><ShieldCheck/><div><p>PARENT CONTROLS</p><h2>Parent Zone</h2></div></div><button onClick={closeParent}><X/></button></header><div className="parent-tabs">{[['overview','Overview'],['categories','Categories'],['videos','Approved videos'],['preferences','Preferences']].map(([id,label])=><button key={id} className={tab===id?'active':''} onClick={()=>setTab(id as any)}>{label}</button>)}</div>
  {tab==='overview'&&<div className="parent-scroll"><div className="parent-section lock-section"><div><ShieldCheck/><div><h3>Kids Lock Mode</h3><p>Keep the child inside approved content.</p></div></div><button className={`toggle ${shared.kidsLock?'on':''}`} onClick={()=>shared.setKidsLock(!shared.kidsLock)}><span/></button></div>{shared.kidsLock&&<div className="safe-lock-preview">You're in Safe Kids Mode!</div>}<div className="parent-section"><h3>Change parent PIN</h3><div className="pin-change"><input type="password" maxLength={4} value={newPin} onChange={e=>setNewPin(e.target.value.replace(/\D/g,''))} placeholder="New 4-digit PIN"/><button onClick={()=>{if(newPin.length===4){shared.setParentPassword(newPin);setNewPin('')}}} disabled={newPin.length!==4}>Save PIN</button></div></div><div className="parent-section"><h3>Age restrictions</h3><div className="age-options">{(['All','3-5','6-8','9-12'] as const).map(a=><button key={a} className={shared.ageRestriction===a?'active':''} onClick={()=>shared.setAgeRestriction(a)}>{a==='All'?'All ages':a}</button>)}</div></div><div className="parent-section"><h3>Screen time</h3><div className="range-row"><span>{minutes} min</span><input type="range" min="15" max="180" step="15" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/></div></div></div>}
  {tab==='categories'&&<div className="parent-scroll"><div className="parent-section"><h3>Manage Allowed Categories</h3><p className="section-help">Choose exactly what appears in the child interface.</p><div className="category-switches">{categories.map(category=><label key={category}><span>{category}</span><input type="checkbox" checked={shared.allowedCategories.includes(category)} onChange={()=>shared.toggleAllowedCategory(category)}/><i/></label>)}</div></div></div>}
  {tab==='videos'&&<div className="parent-scroll"><div className="manage-videos"><h3>Manage Approved Videos</h3><div className="manage-filters"><div className="manage-search"><Search/><input value={videoSearch} onChange={e=>setVideoSearch(e.target.value)} placeholder="Search video titles"/></div><select value={videoCategory} onChange={e=>setVideoCategory(e.target.value)}><option>All</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div><div className="approved-list">{filteredManaged.map(video=><div className="approved-row" key={video.id}><Thumbnail video={video}/><div><strong>{video.title}</strong><span>{video.category} · Age {video.age}</span></div><button className={shared.approvedVideos.includes(video.id)?'approved':'blocked'} onClick={()=>shared.toggleApprovedVideo(video.id)}>{shared.approvedVideos.includes(video.id)?'Approved':'Blocked'}</button></div>)}</div></div></div>}
  {tab==='preferences'&&<div className="parent-scroll"><div className="parent-section"><h3>Search Permissions</h3><div className="permission-row"><span>Allow child search</span><button className={`toggle ${shared.searchAllowed?'on':''}`} onClick={()=>shared.setSearchAllowed(!shared.searchAllowed)}><span/></button></div></div><div className="parent-section"><h3>Content Preferences</h3><div className="preference-grid">{['Educational','Music','Arts & Crafts','Animals','Sports','Science'].map(c=><label key={c}><input type="checkbox" defaultChecked/> {c}</label>)}</div></div><p className="parent-note">These are frontend prototype settings. Settings are synchronized across every preview.</p></div>}
  <button className="save-parent" onClick={closeParent}>Save settings</button></section></div>
}

// Each preview renders the app at the device's real CSS viewport and scales it to the
// width actually available, measured live. The frame is sized to exactly
// deviceSize x scale, so the app always fills its screen edge to edge.
const DEVICES={
  desktop:{label:'Laptop',width:1440,height:900},
  tablet:{label:'Tablet',width:768,height:1024},
  mobile:{label:'Mobile',width:390,height:844},
} as const
const FRAME_CHROME=18 // 8px padding + 1px border on each side of .device-frame

function DeviceFrame({device}:{device:keyof typeof DEVICES}){
  const {label,width,height}=DEVICES[device]
  const wrapRef=useRef<HTMLDivElement>(null)
  const [scale,setScale]=useState(0)
  useLayoutEffect(()=>{
    const el=wrapRef.current
    if(!el) return
    const update=()=>{
      const available=el.clientWidth-FRAME_CHROME
      setScale(available>0?Math.min(1,available/width):0)
    }
    update()
    const observer=new ResizeObserver(update)
    observer.observe(el)
    return ()=>observer.disconnect()
  },[width])
  const screenW=Math.floor(width*scale), screenH=Math.floor(height*scale)
  return <div ref={wrapRef} className={`device-wrap ${device}`}>
    <div className="device-inner" style={{width:screenW+FRAME_CHROME}}>
      <div className="device-label"><span>{label}</span><em>{width} × {height}</em></div>
      <div className="device-frame">
        <div className="device-screen" style={{width:screenW,height:screenH}}>
          {scale>0&&<div className="device-content" style={{width,height,transform:`scale(${scale})`}}><AppShell device={device}/></div>}
        </div>
      </div>
    </div>
  </div>
}

export default function App(){
  const [selected,setSelected]=useState<Video|null>(null)
  const [favorites,setFavorites]=useState<string[]>([])
  const [history,setHistory]=useState<string[]>([])
  const [activeNav,setActiveNav]=useState('Home')
  const [activeCategory,setActiveCategory]=useState('All')
  const [age,setAge]=useState<Age|'All'>('All')
  const [search,setSearch]=useState('')
  const [parentZone,setParentZone]=useState(false)
  const [playback,setPlayback]=useState<'playing'|'paused'>('paused')
  const [playbackPosition,setPlaybackPosition]=useState(0)
  const [completed,setCompleted]=useState(false)
  const [parentAge,setParentAge]=useState('Curious Learners')
  const [parentMinutes,setParentMinutes]=useState(60)
  const [parentPassword,setParentPassword]=useState('1234')
  const [parentVerified,setParentVerified]=useState(false)
  const [kidsLock,setKidsLock]=useState(false)
  const [allowedCategories,setAllowedCategories]=useState<string[]>(categories)
  const [approvedVideos,setApprovedVideos]=useState<string[]>(videos.map(v=>v.id))
  const [searchAllowed,setSearchAllowed]=useState(true)
  const [ageRestriction,setAgeRestriction]=useState<'All'|'3-5'|'6-8'|'9-12'>('All')
  const toggleFavorite=(id:string)=>setFavorites(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id])
  const addHistory=(id:string)=>setHistory(prev=>[id,...prev.filter(x=>x!==id)].slice(0,12))
  const toggleAllowedCategory=(category:string)=>setAllowedCategories(prev=>prev.includes(category)?prev.filter(c=>c!==category):[...prev,category])
  const toggleApprovedVideo=(id:string)=>setApprovedVideos(prev=>prev.includes(id)?prev.filter(v=>v!==id):[...prev,id])
  const value:SharedState={selected,setSelected,activeNav,setActiveNav,activeCategory,setActiveCategory,age,setAge,search,setSearch,favorites,toggleFavorite,history,addHistory,parentZone,setParentZone,playback,setPlayback,playbackPosition,setPlaybackPosition,completed,setCompleted,parentAge,setParentAge,parentMinutes,setParentMinutes,parentPassword,setParentPassword,parentVerified,setParentVerified,kidsLock,setKidsLock,allowedCategories,toggleAllowedCategory,approvedVideos,toggleApprovedVideo,searchAllowed,setSearchAllowed,ageRestriction,setAgeRestriction}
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
  return <SharedContext.Provider value={value}><div className="showcase"><div className="showcase-title"><Logo/><div><span className="live-dot"></span><strong>Responsive preview</strong></div></div><div className="devices">{(['desktop','tablet','mobile'] as const).map(device=><DeviceFrame key={device} device={device}/>)}</div></div></SharedContext.Provider>
}
