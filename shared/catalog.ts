// KIDSTube catalog: shared by the API (database seed, link parsing) and the web app
// (types, and an offline fallback when the API cannot be reached).

export type Age = '3-5' | '6-8' | '9-12'
export type Source = 'youtube' | 'instagram' | 'tiktok' | 'vimeo' | 'dailymotion'
export const SOURCES: Source[] = ['youtube', 'instagram', 'tiktok', 'vimeo', 'dailymotion']
export const SOURCE_LABELS: Record<Source, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', vimeo: 'Vimeo', dailymotion: 'Dailymotion' }
/** Platforms whose videos are portrait (9:16). */
export const VERTICAL_SOURCES: Source[] = ['instagram', 'tiktok']
export type Kind = 'video' | 'short'
export type Status = 'published' | 'draft'
export const AGES: Age[] = ['3-5', '6-8', '9-12']
export const HOME_ROWS = ['popular', 'recommended', 'educational', 'fun'] as const
export type HomeRow = (typeof HOME_ROWS)[number]
export const HOME_ROW_LABELS: Record<HomeRow, string> = {
  popular: 'Popular videos',
  recommended: 'Recommended for your age',
  educational: 'Educational videos',
  fun: 'Fun & entertainment',
}

/** One item of content as the API returns it. */
export type CatalogItem = {
  id: string
  kind: Kind
  source: Source
  externalId: string
  /** Where the video lives on its platform (the link to find it). */
  url: string
  embedUrl: string
  thumbnail: string
  title: string
  channel: string
  duration: string
  category: string
  age: Age
  description: string
  /** Site the video was picked from, e.g. KidVideo.org */
  via: string | null
  homeRows: HomeRow[]
  status: Status
  sortOrder: number
}

export type Catalog = { categories: string[]; videos: CatalogItem[]; shorts: CatalogItem[] }

// ---------- Links ----------

export type ParsedLink = { source: Source; externalId: string; isShort: boolean; /** canonical link to the video on its platform */ url: string }

/** Turns a pasted YouTube, Instagram, TikTok, Vimeo or Dailymotion link into its platform id. */
export function parseVideoLink(link: string): ParsedLink | null {
  const raw = link.trim()
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '')
  const parts = url.pathname.split('/').filter(Boolean)

  if (host === 'instagram.com' && ['reel', 'reels', 'p', 'tv'].includes(parts[0]) && parts[1] && /^[\w-]{5,40}$/.test(parts[1]))
    return { source: 'instagram', externalId: parts[1], isShort: true, url: `https://www.instagram.com/reel/${parts[1]}/` }

  if (host === 'tiktok.com') {
    // tiktok.com/@user/video/123…, tiktok.com/embed/v2/123…, tiktok.com/player/v1/123…
    const i = parts.findIndex((p) => p === 'video' || p === 'v2' || p === 'v1')
    const id = i >= 0 ? parts[i + 1] : undefined
    if (id && /^\d{8,25}$/.test(id)) {
      const user = parts[0]?.startsWith('@') ? parts[0] : null
      return { source: 'tiktok', externalId: id, isShort: true, url: user ? `https://www.tiktok.com/${user}/video/${id}` : `https://www.tiktok.com/embed/v2/${id}` }
    }
    return null
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = [...parts].reverse().find((p) => /^\d{5,12}$/.test(p))
    return id ? { source: 'vimeo', externalId: id, isShort: false, url: `https://vimeo.com/${id}` } : null
  }

  if (host === 'dailymotion.com' || host === 'dai.ly' || host === 'geo.dailymotion.com') {
    const candidate = host === 'dai.ly' ? parts[0] : parts[0] === 'video' ? parts[1] : parts[0] === 'embed' ? parts[2] : url.searchParams.get('video') ?? undefined
    const id = candidate?.split('_')[0]
    return id && /^x[a-z0-9]{4,10}$/i.test(id) ? { source: 'dailymotion', externalId: id, isShort: false, url: `https://www.dailymotion.com/video/${id}` } : null
  }

  let id: string | undefined
  if (host === 'youtu.be') id = parts[0]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com')
    id = url.searchParams.get('v') ?? (['shorts', 'embed', 'live', 'v'].includes(parts[0]) ? parts[1] : undefined)
  if (id && /^[\w-]{11}$/.test(id)) {
    const isShort = parts[0] === 'shorts'
    return { source: 'youtube', externalId: id, isShort, url: watchUrl('youtube', id, isShort ? 'short' : 'video') }
  }
  return null
}

/** Link to the video on its platform. YouTube has separate links for videos and shorts. */
export function watchUrl(source: Source, externalId: string, kind: Kind, knownUrl?: string): string {
  if (source === 'youtube') return kind === 'short' ? `https://www.youtube.com/shorts/${externalId}` : `https://www.youtube.com/watch?v=${externalId}`
  if (knownUrl) return knownUrl
  if (source === 'instagram') return `https://www.instagram.com/reel/${externalId}/`
  if (source === 'tiktok') return `https://www.tiktok.com/embed/v2/${externalId}`
  if (source === 'vimeo') return `https://vimeo.com/${externalId}`
  return `https://www.dailymotion.com/video/${externalId}`
}

export function embedUrl(source: Source, externalId: string): string {
  switch (source) {
    case 'instagram': return `https://www.instagram.com/reel/${externalId}/embed/`
    case 'tiktok': return `https://www.tiktok.com/player/v1/${externalId}`
    case 'vimeo': return `https://player.vimeo.com/video/${externalId}`
    case 'dailymotion': return `https://www.dailymotion.com/embed/video/${externalId}`
    default: return `https://www.youtube.com/embed/${externalId}`
  }
}

/** Built-in thumbnail address, where the platform has a stable one ('' otherwise). */
export function thumbnailUrl(source: Source, externalId: string, kind: Kind): string {
  if (source === 'youtube') return `https://i.ytimg.com/vi/${externalId}/${kind === 'short' ? 'oardefault' : 'hqdefault'}.jpg`
  if (source === 'dailymotion') return `https://www.dailymotion.com/thumbnail/video/${externalId}`
  return ''
}

/** Player address with autoplay switched on where the platform allows it. */
export function playerUrl(source: Source, externalId: string): string {
  const base = embedUrl(source, externalId)
  if (source === 'vimeo') return `${base}?autoplay=1&title=0&byline=0&portrait=0`
  if (source === 'dailymotion') return `${base}?autoplay=1&queue-enable=false&ui-start-screen-info=false`
  if (source === 'tiktok') return `${base}?autoplay=1&music_info=0&description=0&rel=0`
  return base
}

// ---------- Seed data ----------

/**
 * Categories are combined into bigger sections, one step after another: in each step,
 * section → the categories it takes in. Seed data still names the original subject and is
 * filed under the section it ends up in. Add a step to combine more (and a seed batch on
 * the server so existing databases follow).
 */
export const CATEGORY_MERGES: Record<string, string[]>[] = [
  {
    Education: ['Educational', 'Mathematics', 'Science', 'English', 'Reading', 'History', 'Geography', 'Space', 'Technology'],
    'Animals & Nature': ['Animals', 'Nature'],
    'Music & Dance': ['Music', 'Nursery Rhymes', 'Dance'],
    Stories: ['Fairy Tales', 'Bedtime'],
    'Fun & Cartoons': ['Cartoons', 'Funny'],
    'Arts & Crafts': ['Arts & Crafts', 'Drawing', 'DIY', 'Cooking'],
    'Sports & Health': ['Sports', 'Wellbeing'],
  },
  { 'Fun & Crafts': ['Fun & Cartoons', 'Arts & Crafts'] },
]
const STEP_MAPS = CATEGORY_MERGES.map((step) => Object.fromEntries(Object.entries(step).flatMap(([section, names]) => names.map((n) => [n, section]))) as Record<string, string>)
/** Where a category goes in one step (other names stay as they are). */
export const mergedInStep = (step: number, name: string) => STEP_MAPS[step]?.[name] ?? name
/** The section a category ends up in after every step. */
export const mergedCategory = (name: string) => STEP_MAPS.reduce((n, map) => map[n] ?? n, name)
export const SEED_CATEGORIES = [...new Set(Object.keys(CATEGORY_MERGES[0]).map(mergedCategory))]

type SeedVideo = { id: string; title: string; channel: string; duration?: string; category: string; age: Age; description?: string; homeRows?: HomeRow[] }

// Every YouTube id was checked with YouTube oEmbed (exists and can be embedded).
const SEED_VIDEOS: SeedVideo[] = [
  {id:'PRwOBRpCxdY',title:'What Animals Live in the Rainforest?',channel:'Twinkl Educational',duration:'3:43',category:'Animals',age:'6-8',description:'Explore the incredible creatures that live in our rainforests.'},
  {id:'7S7fO7I3mRQ',title:'Learn to Count from 1 to 100!',channel:'Numberblocks',duration:'2:03:41',category:'Mathematics',age:'3-5',description:'Join the Numberblocks for a bright and bouncy counting adventure.',homeRows:['popular', 'recommended']},
  {id:'UQjT5uKp2hg',title:'Why Are There Seasons?',channel:'SciShow Kids',duration:'2:20',category:'Science',age:'6-8',description:'Discover how Earth’s tilt gives us different seasons.',homeRows:['educational']},
  {id:'Y7QvqbwRjLQ',title:'What Makes a Good Story?',channel:'BBC Learning English',duration:'6:17',category:'Reading',age:'9-12',description:'Learn how characters, conflict and choice shape a memorable story.',homeRows:['educational']},
  {id:'ChqnN3cKzXQ',title:'ABC Phonics Chant for Children',channel:'Tora the Teacher',duration:'4:23',category:'English',age:'3-5',description:'Make letter sounds and build your earliest reading skills.',homeRows:['recommended']},
  {id:'VNNvCNOh_Bg',title:'Dinosaurs | The Dr. Binocs Show',channel:'Peekaboo Kidz',duration:'3:27',category:'History',age:'6-8',description:'Travel back in time and meet amazing prehistoric creatures.'},
  {id:'ncORPosDrjI',title:'The Water Cycle | The Dr. Binocs Show',channel:'Peekaboo Kidz',duration:'3:08',category:'Nature',age:'6-8',description:'Follow a drop of water as it travels through the world.',homeRows:['educational']},
  {id:'w36yxLgwUOc',title:'Our Solar System | The Dr. Binocs Show',channel:'Peekaboo Kidz',duration:'4:22',category:'Space',age:'9-12',description:'Tour the planets, moons and wonders of our solar system.',homeRows:['educational']},
  {id:'K6DSMZ8b3LE',title:'Seven Continents Song',channel:'Hopscotch Songs',duration:'2:02',category:'Geography',age:'3-5',description:'Sing along while learning the names of Earth’s continents.',homeRows:['recommended']},
  {id:'KWSFYpdbar4',title:'Jellyfish for Kids',channel:'Learn Bright',duration:'7:05',category:'Animals',age:'6-8',description:'Glide through the ocean and discover dazzling jellyfish.'},
  {id:'t6wv0LXYQr4',title:'How to Draw a Baby Tiger',channel:'Art for Kids Hub',duration:'9:32',category:'Drawing',age:'6-8',description:'Follow easy steps to draw a friendly big cat.',homeRows:['fun']},
  {id:'0hThMoHB88w',title:'Paper Rockets – STEM Activity',channel:'Science Buddies',duration:'1:42',category:'DIY',age:'9-12',description:'Create a simple paper rocket and learn about forces.',homeRows:['fun']},
  {id:'XqZsoesa55w',title:'Baby Shark Dance',channel:'Pinkfong',duration:'2:16',category:'Music',age:'3-5',description:'A cheerful dance and music video for little movers.',homeRows:['popular', 'fun']},
  {id:'9UasekNr8KI',title:'The Wheels on the Bus',channel:'Super Simple Songs',duration:'2:36',category:'Nursery Rhymes',age:'3-5',description:'Sing and move along with a classic nursery rhyme.',homeRows:['popular', 'recommended']},
  {id:'Zu5EOcd-L4U',title:'Milo the Sleepy Mouse',channel:'Snuggle',duration:'23:58',category:'Bedtime',age:'3-5',description:'A calm bedtime tale to help little explorers wind down.',homeRows:['recommended']},
  {id:'-gdcgnSrUvU',title:'The Three Little Pigs',channel:'Fairy Tales and Stories for Kids',duration:'7:01',category:'Fairy Tales',age:'6-8',description:'Retelling a classic tale with smart lessons about planning.'},
  {id:'9vdO2Qm7q1w',title:'Make Your Own Cardboard Castle',channel:'Kidspot',duration:'0:51',category:'Arts & Crafts',age:'9-12',description:'Turn everyday cardboard into a bright fantasy castle.'},
  {id:'WsWhi2oxl4E',title:'Quick Frozen Fruit Snack',channel:'Lisa Nguyen',duration:'0:21',category:'Cooking',age:'6-8',description:'Create a colorful fruit snack with a grown-up.'},
  {id:'skSbg1IGup8',title:'Morning Kids Workout',channel:'Little Sports',duration:'15:41',category:'Sports',age:'6-8',description:'Stretch, hop and move through a playful morning routine.',homeRows:['popular']},
  {id:'BQ9q4U2P3ig',title:'Banana Banana Meatball Dance',channel:'GoNoodle',duration:'3:09',category:'Dance',age:'3-5',description:'Get moving with a simple, joyful dance-along.',homeRows:['popular']},
  {id:'lpeyoRSpMNg',title:'What Is Coding?',channel:'Scratch Garden',duration:'3:19',category:'Technology',age:'9-12',description:'A friendly introduction to instructions, logic and coding.',homeRows:['fun']},
  {id:'LvWjMWnLfww',title:'The Feelings Song with Elmo',channel:'Sesame Street',duration:'1:47',category:'Wellbeing',age:'3-5',description:'Learn to recognize big feelings and healthy ways to talk about them.'},
  {id:'MEpTX_EujRs',title:'Famous Inventions for Kids!',channel:'Vooks',duration:'8:53',category:'Educational',age:'9-12',description:'Test your knowledge of clever inventions and inventors.',homeRows:['educational']},
  {id:'qEGx2PWNs1k',title:'Fun Riddles for Smart Kids',channel:'Quiz Dino',duration:'32:46',category:'Funny',age:'9-12',description:'Try these short riddles and train your creative thinking.',homeRows:['fun']}
]

// Picked from https://kidvideo.org/ — that site lists YouTube videos.
const SEED_KIDVIDEO: SeedVideo[] = [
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
  {id:'p1KcY_hCeFY',title:"Oliver's Best 1 Hour of Fun Videos",channel:'Diana and Roma EN',duration:'1:01:57',category:'Funny',age:'3-5',description:'An hour of playful adventures with Oliver.'}
]

// YouTube Shorts from kids' channels (checked: exists, embeddable, vertical).
const SEED_SHORTS: SeedVideo[] = [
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
  {id:'bVmR992NFSM',title:'Bloopers from Weird But True!',channel:'Nat Geo Kids',category:'Animals',age:'6-8'}
]

// Videos from other platforms (each checked with the platform's oEmbed/API on 2026-12-16).
type SeedOther = SeedVideo & { source: Source; kind: Kind; url: string; thumbnail?: string }
const vimeoThumb = (path: string) => `https://i.vimeocdn.com/video/${path}-d_640x360`
export const SEED_OTHER_PLATFORMS: SeedOther[] = [
  // Vimeo: family-friendly animated shorts (from Vimeo's own family list)
  { source: 'vimeo', kind: 'video', id: '359281775', url: 'https://vimeo.com/359281775', title: 'Maestro', channel: 'Illogic Studios', duration: '1:44', category: 'Music', age: '3-5', description: 'Woodland creatures put on a surprise night-time concert.', thumbnail: vimeoThumb('813130850-800c151a3b40edfb2ec6530a8380fafce958e245f6df1f4d0b3e866233656f71') },
  { source: 'vimeo', kind: 'video', id: '35226839', url: 'https://vimeo.com/35226839', title: 'Good Morning Sun', channel: 'HenrikBC', duration: '1:11', category: 'Funny', age: '3-5', description: 'A funny little animation about waking up the sun.', thumbnail: vimeoThumb('572710702-688c1fce34fb3ec0f731214e52e7ac27c47d170d0a1fd0a2aeb4ca577b0678c0') },
  { source: 'vimeo', kind: 'video', id: '231344456', url: 'https://vimeo.com/231344456', title: 'JUMPY', channel: 'Anthony Falleroni', duration: '3:37', category: 'Cartoons', age: '6-8', description: 'An animated short about a very bouncy adventure.', thumbnail: vimeoThumb('761258757-2049d7e7a654143e94c64e333bdc14432c5ded0708e59db91f7a4aebfab6eedb') },
  { source: 'vimeo', kind: 'video', id: '255370388', url: 'https://vimeo.com/255370388', title: 'Dean Goes Surfing', channel: 'Voyager', duration: '3:45', category: 'Sports', age: '6-8', description: 'Dean heads to the beach to catch his first wave.', thumbnail: vimeoThumb('682759505-e044a876fcc9e4e0b238a8da86dfecf4c371a6e47ff3c2980079c6c455748084') },
  { source: 'vimeo', kind: 'video', id: '228626241', url: 'https://vimeo.com/228626241', title: 'DIY - Volume One', channel: 'Encyclopedia Pictura', duration: '10:27', category: 'Arts & Crafts', age: '6-8', description: 'Kids from the DIY.org community make and build amazing things.', thumbnail: vimeoThumb('705453562-bba1ec6d55c8f7cf13016e9677933cc2bf0fe910ba9d31b97ea7925169374b4f') },
  { source: 'vimeo', kind: 'video', id: '58659769', url: 'https://vimeo.com/58659769', title: 'The Scared is Scared', channel: 'Bianca Giaever', duration: '7:52', category: 'Fairy Tales', age: '6-8', description: 'A story told by a six-year-old, brought to life on screen.', thumbnail: vimeoThumb('410748961-3241583a9dc12173d5a0e7d671eef7d0e604a062687992e9a9edb70280fa48ae') },
  // Dailymotion: verified channels
  { source: 'dailymotion', kind: 'video', id: 'x88ozx2', url: 'https://www.dailymotion.com/video/x88ozx2', title: 'Science Experiment With Bubbles!', channel: 'SYOK English', duration: '0:42', category: 'Science', age: '6-8', description: 'A quick, colourful bubble experiment to try at home.' },
  { source: 'dailymotion', kind: 'video', id: 'x73najc', url: 'https://www.dailymotion.com/video/x73najc', title: 'Just 4 Kids: Science Made Easier', channel: 'PTV Philippines', duration: '3:19', category: 'Science', age: '6-8', description: 'Simple science explained for curious kids.' },
  { source: 'dailymotion', kind: 'video', id: 'x5u21e0', url: 'https://www.dailymotion.com/video/x5u21e0', title: 'Flashcards for Kids: Domestic Animals', channel: 'AppuSeries', duration: '3:59', category: 'Animals', age: '3-5', description: 'Learn the names of farm and home animals.' },
  { source: 'dailymotion', kind: 'video', id: 'x4d5qat', url: 'https://www.dailymotion.com/video/x4d5qat', title: 'Animal Names and Sounds', channel: 'Kids Collection', duration: '0:57', category: 'Animals', age: '3-5', description: '3D animals and the sounds they make.' },
  { source: 'dailymotion', kind: 'video', id: 'x8be3kc', url: 'https://www.dailymotion.com/video/x8be3kc', title: '7 Awesome Drawing Tricks for Kids', channel: 'Noise Education TV', duration: '6:04', category: 'Drawing', age: '6-8', description: 'Easy tricks to turn simple shapes into drawings.' },
  { source: 'dailymotion', kind: 'video', id: 'x7lhn6q', url: 'https://www.dailymotion.com/video/x7lhn6q', title: 'Easy Maths Tricks', channel: 'Webdunia English', duration: '3:55', category: 'Mathematics', age: '9-12', description: 'Clever shortcuts that make maths faster.' },
  { source: 'dailymotion', kind: 'video', id: 'x5rnep3', url: 'https://www.dailymotion.com/video/x5rnep3', title: 'Basic Math for Kids: Addition', channel: 'Catrack Kids', duration: '3:12', category: 'Mathematics', age: '3-5', description: 'Learn to add numbers step by step.' },
  { source: 'dailymotion', kind: 'short', id: 'x9d5btc', url: 'https://www.dailymotion.com/video/x9d5btc', title: 'Water Droplet Drawing Game', channel: '5-Minute Crafts Recycle', duration: '0:30', category: 'Drawing', age: '6-8', description: 'A colourful drawing game with water droplets.' },
  // TikTok: official Sesame Street and National Geographic accounts
  { source: 'tiktok', kind: 'short', id: '7428602724100459818', url: 'https://www.tiktok.com/@sesamestreet/video/7428602724100459818', title: "It's Elmo's World! Dance Along", channel: 'Sesame Street', category: 'Dance', age: '3-5' },
  { source: 'tiktok', kind: 'short', id: '7467370375660375342', url: 'https://www.tiktok.com/@sesamestreet/video/7467370375660375342', title: "Elmo's Got a Song for You!", channel: 'Sesame Street', category: 'Music', age: '3-5' },
  { source: 'tiktok', kind: 'short', id: '7330316476026473759', url: 'https://www.tiktok.com/@sesamestreet/video/7330316476026473759', title: 'Tell Elmo How You Are Doing', channel: 'Sesame Street', category: 'Wellbeing', age: '3-5' },
  { source: 'tiktok', kind: 'short', id: '7493170483068767531', url: 'https://www.tiktok.com/@sesamestreet/video/7493170483068767531', title: 'We All Have Hard Days', channel: 'Sesame Street', category: 'Wellbeing', age: '3-5' },
  { source: 'tiktok', kind: 'short', id: '7322508675250244906', url: 'https://www.tiktok.com/@natgeoanimals/video/7322508675250244906', title: 'The Newest Wolf Pups in the Pack', channel: 'Nat Geo Animals', category: 'Animals', age: '6-8' },
  { source: 'tiktok', kind: 'short', id: '7659027623196118286', url: 'https://www.tiktok.com/@natgeoanimals/video/7659027623196118286', title: 'Polar Bear Cubs Have Personalities!', channel: 'Nat Geo Animals', category: 'Animals', age: '6-8' },
  { source: 'tiktok', kind: 'short', id: '7469789615851965739', url: 'https://www.tiktok.com/@natgeoanimals/video/7469789615851965739', title: 'A Playful Golden Snub-Nosed Monkey', channel: 'Nat Geo Animals', category: 'Animals', age: '6-8' },
  { source: 'tiktok', kind: 'short', id: '7273223979454762283', url: 'https://www.tiktok.com/@natgeo/video/7273223979454762283', title: 'Baby Meerkat Yawn', channel: 'National Geographic', category: 'Animals', age: '3-5' },
  { source: 'tiktok', kind: 'short', id: '7508372162760248622', url: 'https://www.tiktok.com/@natgeo/video/7508372162760248622', title: 'Baby Zebras with Big Personalities', channel: 'National Geographic', category: 'Animals', age: '6-8' },
  { source: 'tiktok', kind: 'short', id: '7231266031002602795', url: 'https://www.tiktok.com/@natgeo/video/7231266031002602795', title: 'The Cutest Seal Mum and Baby', channel: 'National Geographic', category: 'Animals', age: '3-5' },
]

export function otherPlatformItems(): CatalogItem[] {
  return SEED_OTHER_PLATFORMS.map((v, i) => ({
    id: `${v.kind}-${v.source}-${v.id}`,
    kind: v.kind,
    source: v.source,
    externalId: v.id,
    url: v.url,
    embedUrl: embedUrl(v.source, v.id),
    thumbnail: v.thumbnail ?? thumbnailUrl(v.source, v.id, v.kind),
    title: v.title,
    channel: v.channel,
    duration: v.duration ?? '',
    category: mergedCategory(v.category),
    age: v.age,
    description: v.description ?? '',
    via: null,
    homeRows: [],
    status: 'published',
    sortOrder: 1000 + i,
  }))
}

function toItem(v: SeedVideo, kind: Kind, index: number, via: string | null): CatalogItem {
  return {
    id: `${kind}-${v.id}`,
    kind,
    source: 'youtube',
    externalId: v.id,
    url: watchUrl('youtube', v.id, kind),
    embedUrl: embedUrl('youtube', v.id),
    thumbnail: thumbnailUrl('youtube', v.id, kind),
    title: v.title,
    channel: v.channel,
    duration: v.duration ?? '',
    category: mergedCategory(v.category),
    age: v.age,
    description: v.description ?? '',
    via,
    homeRows: v.homeRows ?? [],
    status: 'published',
    sortOrder: index,
  }
}

export const SEED_CATALOG: Catalog = {
  categories: SEED_CATEGORIES,
  videos: [
    ...SEED_VIDEOS.map((v, i) => toItem(v, 'video', i, null)),
    ...SEED_KIDVIDEO.map((v, i) => toItem(v, 'video', SEED_VIDEOS.length + i, 'KidVideo.org')),
  ],
  shorts: SEED_SHORTS.map((v, i) => toItem(v, 'short', i, null)),
}
for (const item of otherPlatformItems()) (item.kind === 'video' ? SEED_CATALOG.videos : SEED_CATALOG.shorts).push(item)
