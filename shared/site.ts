// Site settings: everything about the KIDSTube app's look and wording that the CMS can change.
// Shared by the API (validation, defaults) and the web app (rendering, offline defaults).

import { AGES, HOME_ROWS, SOURCES, type Age } from './catalog.js'

/** Icons the CMS can pick for menu items and categories (lucide-react names). */
export const ICON_NAMES = [
  'Home', 'Clapperboard', 'Compass', 'BookOpen', 'Sparkles', 'Music2', 'Dices', 'Microscope', 'Moon', 'Palette',
  'PawPrint', 'Trophy', 'Heart', 'History', 'FlaskConical', 'Calculator', 'Telescope', 'Globe2', 'Leaf', 'Rocket',
  'Star', 'Smile', 'Brush', 'Scissors', 'ChefHat', 'Bike', 'Cpu', 'Languages', 'Landmark', 'Baby', 'Bed', 'Drama',
  'Puzzle', 'Lightbulb', 'Gamepad2', 'Tv', 'Film', 'GraduationCap', 'Sun', 'Flower2', 'Fish', 'Bird', 'Car',
  'Sprout', 'HeartPulse', 'PersonStanding',
] as const
export type IconName = (typeof ICON_NAMES)[number]

/** Fonts offered in the CMS (Google Fonts), with the weights each one has. */
export const FONTS: Record<string, string> = {
  Nunito: '400;600;700;800;900',
  Fredoka: '400;500;600;700',
  'Baloo 2': '400;500;600;700;800',
  Quicksand: '400;500;600;700',
  Poppins: '400;500;600;700;800;900',
  Lexend: '400;500;600;700;800;900',
  'Comic Neue': '400;700',
  Inter: '400;500;600;700;800;900',
  'Atkinson Hyperlegible': '400;700',
}

export type NavTarget = 'home' | 'shorts' | 'explore' | 'favorites' | 'history' | `category:${string}`
export const FIXED_TARGETS: { value: NavTarget; label: string }[] = [
  { value: 'home', label: 'Home page' },
  { value: 'shorts', label: 'Shorts' },
  { value: 'explore', label: 'Explore page' },
  { value: 'favorites', label: 'Favorites' },
  { value: 'history', label: 'Watch history' },
]
export type NavItem = { id: string; label: string; icon: IconName; target: NavTarget; visible: boolean }

export const SECTION_TYPES = ['hero', 'announcement', 'shorts', 'continue', 'videos', 'categories'] as const
export type SectionType = (typeof SECTION_TYPES)[number]
export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  hero: 'Featured banner',
  announcement: 'Announcement bar',
  shorts: 'Shorts shelf',
  continue: 'Continue watching',
  videos: 'Row of videos',
  categories: 'Category tiles',
}
export const FILTER_TYPES = ['homeRow', 'category', 'source', 'via', 'parent', 'latest', 'all'] as const
export type FilterType = (typeof FILTER_TYPES)[number]
export const FILTER_LABELS: Record<FilterType, string> = {
  homeRow: 'Videos tagged for a home row',
  category: 'Videos in a category',
  source: 'Videos from a platform',
  via: 'Videos picked from a site (e.g. KidVideo.org)',
  parent: 'Videos a parent added',
  latest: 'Newest videos',
  all: 'All videos',
}
export type VideoFilter = { by: FilterType; value: string }
export type HomeSection = { id: string; type: SectionType; title: string; eyebrow: string; visible: boolean; filter: VideoFilter; limit: number }

/** Every piece of wording in the app that the CMS can change. */
export const TEXT_FIELDS = [
  { key: 'searchPlaceholder', group: 'Top bar', label: 'Search box hint', value: 'What do you want to learn or watch?' },
  { key: 'searchSuggestions', group: 'Top bar', label: 'Suggested searches (comma separated)', value: 'Animals, Space, Music, Science, Drawing' },
  { key: 'parentButton', group: 'Top bar', label: 'Parent button', value: 'Parent Zone' },
  { key: 'safeMode', group: 'Top bar', label: 'Safe mode badge', value: "You're in Safe Kids Mode!" },
  { key: 'seeAll', group: 'Home page', label: '"See all" link', value: 'See all' },
  { key: 'shortsButton', group: 'Home page', label: 'Shorts shelf button', value: 'Watch shorts' },
  { key: 'moreVideos', group: 'Home page', label: 'Rows that keep loading at the end', value: 'More to watch' },
  { key: 'exploreEyebrow', group: 'Explore page', label: 'Small heading', value: 'DISCOVER SOMETHING NEW' },
  { key: 'exploreTitle', group: 'Explore page', label: 'Title', value: 'Explore your world' },
  { key: 'exploreSubtitle', group: 'Explore page', label: 'Subtitle', value: 'Hand-picked videos for curious explorers.' },
  { key: 'exploreRow', group: 'Explore page', label: 'Video row title', value: 'Explore popular videos' },
  { key: 'categoryEyebrow', group: 'Category page', label: 'Small heading', value: 'EXPLORE & DISCOVER' },
  { key: 'categorySubtitle', group: 'Category page', label: 'Subtitle', value: 'Curated KIDSTube adventures for curious minds.' },
  { key: 'categoryCount', group: 'Category page', label: 'Counter label', value: 'approved videos' },
  { key: 'favoritesEyebrow', group: 'Favorites & history', label: 'Favorites small heading', value: 'YOUR SPECIAL COLLECTION' },
  { key: 'favoritesTitle', group: 'Favorites & history', label: 'Favorites title', value: 'Favorites' },
  { key: 'favoritesSubtitle', group: 'Favorites & history', label: 'Favorites subtitle', value: 'Keep all your favorite discoveries together.' },
  { key: 'favoritesEmptyTitle', group: 'Favorites & history', label: 'No favorites yet: title', value: 'Build your first favorites list' },
  { key: 'favoritesEmptyText', group: 'Favorites & history', label: 'No favorites yet: text', value: 'Tap the heart on any video to save it here.' },
  { key: 'historyEyebrow', group: 'Favorites & history', label: 'History small heading', value: 'PICK UP WHERE YOU LEFT OFF' },
  { key: 'historyTitle', group: 'Favorites & history', label: 'History title', value: 'Watch History' },
  { key: 'historySubtitle', group: 'Favorites & history', label: 'History subtitle', value: 'Your recently watched KIDSTube adventures live here.' },
  { key: 'historyEmptyTitle', group: 'Favorites & history', label: 'No history yet: title', value: 'Start a new adventure' },
  { key: 'historyEmptyText', group: 'Favorites & history', label: 'No history yet: text', value: 'Videos you watch will appear here automatically.' },
  { key: 'emptyButton', group: 'Favorites & history', label: 'Empty page button', value: 'Explore videos' },
  { key: 'noResultsTitle', group: 'Search', label: 'No results: title', value: 'No videos found' },
  { key: 'noResultsText', group: 'Search', label: 'No results: text', value: 'Try another search or age group. Here are some videos you can watch:' },
  { key: 'watchNext', group: 'Watch page', label: 'Side list title', value: 'Explore next' },
  { key: 'doneKicker', group: 'Watch page', label: 'Finished: small heading', value: 'YOU DID IT!' },
  { key: 'doneTitle', group: 'Watch page', label: 'Finished: title', value: 'Great job! You finished watching!' },
  { key: 'doneText', group: 'Watch page', label: 'Finished: text', value: 'That was an amazing adventure. What do you want to explore next?' },
  { key: 'shortsRelated', group: 'Shorts', label: 'Related tray title', value: 'More like this' },
  { key: 'shortsMore', group: 'Shorts', label: 'Tray title when nothing is related', value: 'More shorts' },
  { key: 'shortsEmpty', group: 'Shorts', label: 'No shorts: title', value: 'No shorts to show' },
  { key: 'breakTitle', group: 'Screen-time break', label: 'Title', value: "That's all the watching for today!" },
  { key: 'breakText', group: 'Screen-time break', label: 'Text', value: 'Go play, read or stretch, and come back tomorrow.' },
] as const
export type TextKey = (typeof TEXT_FIELDS)[number]['key']

export type SiteSettings = {
  brand: { name: string; pageTitle: string; logoUrl: string; faviconUrl: string }
  theme: { primary: string; secondary: string; accent: string; text: string; background: string; surface: string; font: string; roundness: number; customCss: string }
  hero: { badge: string; title: string; subtitle: string; buttonText: string; videoId: string; colorFrom: string; colorTo: string; textColor: string; imageUrl: string }
  announcement: { text: string; link: string; color: string; textColor: string }
  home: HomeSection[]
  nav: NavItem[]
  texts: Record<TextKey, string>
  features: { shorts: boolean; explore: boolean; favorites: boolean; history: boolean; search: boolean; parentZone: boolean; ageFilter: boolean }
  parent: { dailyMinutes: number; searchAllowed: boolean; kidsLock: boolean; ageRestriction: 'All' | Age }
  profile: { name: string; subtitle: string }
  /** Home page: a row of shorts after every N rows of long videos (0 = never). */
  layout: { shortsEvery: number }
}

const section = (id: string, type: SectionType, title: string, eyebrow: string, filter: VideoFilter = { by: 'all', value: '' }, limit = 12, visible = true): HomeSection =>
  ({ id, type, title, eyebrow, visible, filter, limit })
const nav = (id: string, label: string, icon: IconName, target: NavTarget): NavItem => ({ id, label, icon, target, visible: true })

export const DEFAULT_SITE: SiteSettings = {
  brand: { name: 'KIDSTube', pageTitle: 'KIDSTube — Learn • Play • Grow', logoUrl: '', faviconUrl: '' },
  theme: { primary: '#7357e8', secondary: '#43b5f5', accent: '#ffd45c', text: '#20243a', background: '#f7f8fc', surface: '#ffffff', font: 'Nunito', roundness: 1, customCss: '' },
  hero: {
    badge: 'Featured today', title: 'Blast off into\nspace adventures!', subtitle: 'Explore planets, stars and the wonders above us.',
    buttonText: 'Watch now', videoId: 'video-w36yxLgwUOc', colorFrom: '#7357e8', colorTo: '#5c91ef', textColor: '#ffffff', imageUrl: '',
  },
  announcement: { text: '', link: '', color: '#fff1c9', textColor: '#6d5a20' },
  home: [
    section('announcement', 'announcement', 'Announcement', ''),
    section('hero', 'hero', 'Featured banner', '', undefined, 12, false), // hidden; switch on in the CMS
    section('shorts', 'shorts', 'Shorts', 'Quick and fun', undefined, 10),
    section('continue', 'continue', 'Continue watching', 'Made for curious minds'),
    section('popular', 'videos', 'Popular videos', 'Made for curious minds', { by: 'homeRow', value: 'popular' }),
    section('recommended', 'videos', 'Recommended for your age', 'Made for curious minds', { by: 'homeRow', value: 'recommended' }),
    section('educational', 'videos', 'Educational videos', 'Made for curious minds', { by: 'homeRow', value: 'educational' }),
    section('kidvideo', 'videos', 'From KidVideo.org', 'Made for curious minds', { by: 'via', value: 'KidVideo.org' }),
    section('instagram', 'videos', 'Instagram reels', 'Made for curious minds', { by: 'source', value: 'instagram' }),
    section('parent', 'videos', 'Added by your parent', 'Made for curious minds', { by: 'parent', value: '' }),
    section('fun', 'videos', 'Fun & entertainment', 'Made for curious minds', { by: 'homeRow', value: 'fun' }),
    section('categories', 'categories', 'Explore categories', 'Find something new', undefined, 8),
  ],
  nav: [
    nav('home', 'Home', 'Home', 'home'),
    nav('shorts', 'Shorts', 'Clapperboard', 'shorts'),
    nav('explore', 'Explore', 'Compass', 'explore'),
    nav('educational', 'Education', 'GraduationCap', 'category:Education'),
    nav('entertainment', 'Fun & Crafts', 'Sparkles', 'category:Fun & Crafts'),
    nav('music', 'Music & Dance', 'Music2', 'category:Music & Dance'),
    nav('stories', 'Stories', 'Moon', 'category:Stories'),
    nav('animals', 'Animals & Nature', 'PawPrint', 'category:Animals & Nature'),
    nav('sports', 'Sports & Health', 'Trophy', 'category:Sports & Health'),
    nav('favorites', 'Favorites', 'Heart', 'favorites'),
    nav('history', 'Watch History', 'History', 'history'),
  ],
  texts: Object.fromEntries(TEXT_FIELDS.map((f) => [f.key, f.value])) as Record<TextKey, string>,
  features: { shorts: true, explore: true, favorites: true, history: true, search: true, parentZone: true, ageFilter: true },
  parent: { dailyMinutes: 60, searchAllowed: true, kidsLock: false, ageRestriction: 'All' },
  profile: { name: 'Alex Explorer', subtitle: 'Curious Learner' },
  layout: { shortsEvery: 4 },
}

/** Ready-made colour sets the CMS offers. */
export const THEME_PRESETS: { name: string; theme: Partial<SiteSettings['theme']>; hero: Pick<SiteSettings['hero'], 'colorFrom' | 'colorTo'> }[] = [
  { name: 'KIDSTube purple', theme: { primary: '#7357e8', secondary: '#43b5f5', accent: '#ffd45c', text: '#20243a', background: '#f7f8fc', surface: '#ffffff' }, hero: { colorFrom: '#7357e8', colorTo: '#5c91ef' } },
  { name: 'Ocean', theme: { primary: '#0e7cc9', secondary: '#22c3c3', accent: '#ffc94a', text: '#132a3e', background: '#f1f8fc', surface: '#ffffff' }, hero: { colorFrom: '#0e7cc9', colorTo: '#22c3c3' } },
  { name: 'Jungle', theme: { primary: '#2f9e5b', secondary: '#8bc34a', accent: '#ffb627', text: '#1e2d24', background: '#f3f9f2', surface: '#ffffff' }, hero: { colorFrom: '#2f9e5b', colorTo: '#8bc34a' } },
  { name: 'Sunset', theme: { primary: '#f0602b', secondary: '#f7a531', accent: '#ffd84d', text: '#2d1e1a', background: '#fff7f2', surface: '#ffffff' }, hero: { colorFrom: '#f0602b', colorTo: '#f7a531' } },
  { name: 'Candy', theme: { primary: '#e0458f', secondary: '#9b5de5', accent: '#ffd23f', text: '#2b1d2e', background: '#fdf4f9', surface: '#ffffff' }, hero: { colorFrom: '#e0458f', colorTo: '#9b5de5' } },
  { name: 'Night sky', theme: { primary: '#8b7bff', secondary: '#4cc9f0', accent: '#ffd166', text: '#eef0ff', background: '#14162b', surface: '#1f2240' }, hero: { colorFrom: '#3a2f9e', colorTo: '#1b4f8f' } },
]

// ---------- Validation: anything stored or received is cleaned to this shape ----------

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown, fallback: string, max = 300) => (typeof v === 'string' ? v.replace(/\s+$/, '').slice(0, max) : fallback)
const color = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback)
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const num = (v: unknown, min: number, max: number, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback)
/** Only https links and our own paths (e.g. /api/media/…); never javascript:, data: or //other-site. */
export const safeUrl = (v: unknown, fallback = '') => {
  if (typeof v !== 'string') return fallback
  const s = v.trim().slice(0, 1000)
  if (s === '') return ''
  if (/^\/(?!\/)/.test(s) && !/[\s\\]/.test(s)) return s
  try {
    return new URL(s).protocol === 'https:' ? s : fallback
  } catch {
    return fallback
  }
}
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback)
const ID = /^[\w-]{1,40}$/

function cleanTarget(v: unknown): NavTarget {
  if (typeof v === 'string') {
    if (FIXED_TARGETS.some((t) => t.value === v)) return v as NavTarget
    if (v.startsWith('category:') && v.length > 9) return `category:${v.slice(9, 69)}`
  }
  return 'home'
}

function cleanFilter(v: unknown): VideoFilter {
  const f = isObj(v) ? v : {}
  const by = pick(f.by, FILTER_TYPES, 'all')
  let value = text(f.value, '', 80).trim()
  if (by === 'homeRow') value = pick(value, HOME_ROWS, 'popular')
  if (by === 'source') value = pick(value, SOURCES, 'youtube')
  if (by === 'parent' || by === 'latest' || by === 'all') value = ''
  return { by, value }
}

/** Cleans settings from the database, an API request or the browser cache. Missing parts get defaults. */
export function normalizeSite(input: unknown): SiteSettings {
  const s = isObj(input) ? input : {}
  const d = DEFAULT_SITE
  const part = (key: keyof SiteSettings) => (isObj(s[key]) ? (s[key] as Record<string, unknown>) : {})
  const brand = part('brand'), theme = part('theme'), hero = part('hero'), ann = part('announcement')
  const texts = part('texts'), features = part('features'), parent = part('parent'), profile = part('profile')

  const seen = new Set<string>()
  const home = Array.isArray(s.home)
    ? s.home.filter(isObj).slice(0, 40).flatMap((h): HomeSection[] => {
        const id = typeof h.id === 'string' && ID.test(h.id) ? h.id : ''
        const type = pick(h.type, SECTION_TYPES, 'videos')
        // one banner and one announcement bar; ids unique
        if (!id || seen.has(id) || ((type === 'hero' || type === 'announcement') && seen.has(`type:${type}`))) return []
        seen.add(id)
        seen.add(`type:${type}`)
        return [{ id, type, title: text(h.title, '', 120), eyebrow: text(h.eyebrow, '', 80), visible: bool(h.visible, true), filter: cleanFilter(h.filter), limit: Math.round(num(h.limit, 1, 48, 12)) }]
      })
    : d.home

  const navSeen = new Set<string>()
  const navItems = Array.isArray(s.nav)
    ? s.nav.filter(isObj).slice(0, 40).flatMap((n): NavItem[] => {
        const id = typeof n.id === 'string' && ID.test(n.id) ? n.id : ''
        if (!id || navSeen.has(id)) return []
        navSeen.add(id)
        return [{ id, label: text(n.label, 'Menu item', 40).trim() || 'Menu item', icon: pick(n.icon, ICON_NAMES, 'Sparkles'), target: cleanTarget(n.target), visible: bool(n.visible, true) }]
      })
    : d.nav

  return {
    brand: {
      name: text(brand.name, d.brand.name, 60).trim() || d.brand.name,
      pageTitle: text(brand.pageTitle, d.brand.pageTitle, 120).trim() || d.brand.pageTitle,
      logoUrl: safeUrl(brand.logoUrl),
      faviconUrl: safeUrl(brand.faviconUrl),
    },
    theme: {
      primary: color(theme.primary, d.theme.primary),
      secondary: color(theme.secondary, d.theme.secondary),
      accent: color(theme.accent, d.theme.accent),
      text: color(theme.text, d.theme.text),
      background: color(theme.background, d.theme.background),
      surface: color(theme.surface, d.theme.surface),
      font: typeof theme.font === 'string' && theme.font in FONTS ? theme.font : d.theme.font,
      roundness: Math.round(num(theme.roundness, 0, 1.6, d.theme.roundness) * 10) / 10,
      customCss: text(theme.customCss, '', 20000),
    },
    hero: {
      badge: text(hero.badge, d.hero.badge, 60),
      title: text(hero.title, d.hero.title, 120),
      subtitle: text(hero.subtitle, d.hero.subtitle, 240),
      buttonText: text(hero.buttonText, d.hero.buttonText, 40),
      videoId: text(hero.videoId, d.hero.videoId, 120).trim(),
      colorFrom: color(hero.colorFrom, d.hero.colorFrom),
      colorTo: color(hero.colorTo, d.hero.colorTo),
      textColor: color(hero.textColor, d.hero.textColor),
      imageUrl: safeUrl(hero.imageUrl),
    },
    announcement: { text: text(ann.text, '', 240), link: safeUrl(ann.link), color: color(ann.color, d.announcement.color), textColor: color(ann.textColor, d.announcement.textColor) },
    home,
    nav: navItems,
    texts: Object.fromEntries(TEXT_FIELDS.map((f) => [f.key, text(texts[f.key], f.value, 300)])) as Record<TextKey, string>,
    features: Object.fromEntries(Object.entries(d.features).map(([k, v]) => [k, bool(features[k], v)])) as SiteSettings['features'],
    parent: {
      dailyMinutes: Math.round(num(parent.dailyMinutes, 15, 180, d.parent.dailyMinutes) / 15) * 15,
      searchAllowed: bool(parent.searchAllowed, d.parent.searchAllowed),
      kidsLock: bool(parent.kidsLock, d.parent.kidsLock),
      ageRestriction: pick(parent.ageRestriction, ['All', ...AGES] as const, 'All'),
    },
    profile: { name: text(profile.name, d.profile.name, 40).trim() || d.profile.name, subtitle: text(profile.subtitle, d.profile.subtitle, 60) },
    layout: { shortsEvery: Math.round(num(part('layout').shortsEvery, 0, 20, d.layout.shortsEvery)) },
  }
}

/** Category look, managed in the CMS's Categories page. */
export type CategoryInfo = { name: string; icon: IconName; color: string; featured: boolean }
export const CATEGORY_STYLE_DEFAULTS: Record<string, { icon: IconName; color: string }> = {
  // the combined sections
  Education: { icon: 'GraduationCap', color: '#e4dcff' },
  'Animals & Nature': { icon: 'PawPrint', color: '#bdf2cf' },
  'Music & Dance': { icon: 'Music2', color: '#ffd9ec' },
  Stories: { icon: 'Moon', color: '#e9dcff' },
  'Fun & Cartoons': { icon: 'Smile', color: '#fff0a8' },
  'Fun & Crafts': { icon: 'Sparkles', color: '#ffe6c4' },
  'Sports & Health': { icon: 'Trophy', color: '#c8e9ff' },
  // single subjects (older databases, or new ones made in the CMS)
  Science: { icon: 'FlaskConical', color: '#aee8ff' },
  Mathematics: { icon: 'Calculator', color: '#ffe7a3' },
  Animals: { icon: 'PawPrint', color: '#bdf2cf' },
  Space: { icon: 'Telescope', color: '#d9c8ff' },
  Reading: { icon: 'BookOpen', color: '#ffd1cc' },
  Sports: { icon: 'Trophy', color: '#c8e9ff' },
  Music: { icon: 'Music2', color: '#ffd9ec' },
  'Arts & Crafts': { icon: 'Palette', color: '#ffe0b8' },
  Technology: { icon: 'Cpu', color: '#d6e4ff' },
  Educational: { icon: 'GraduationCap', color: '#e4dcff' },
  English: { icon: 'Languages', color: '#ffe7a3' },
  Nature: { icon: 'Leaf', color: '#c9f2d4' },
  History: { icon: 'Landmark', color: '#f3e1c7' },
  Geography: { icon: 'Globe2', color: '#c8e9ff' },
  Cartoons: { icon: 'Tv', color: '#ffd1cc' },
  Funny: { icon: 'Smile', color: '#fff0a8' },
  'Nursery Rhymes': { icon: 'Baby', color: '#ffdcef' },
  Bedtime: { icon: 'Bed', color: '#dcd6ff' },
  'Fairy Tales': { icon: 'Moon', color: '#e9dcff' },
  Drawing: { icon: 'Brush', color: '#ffe3cf' },
  DIY: { icon: 'Scissors', color: '#d7f5e6' },
  Cooking: { icon: 'ChefHat', color: '#ffe6c4' },
  Dance: { icon: 'PersonStanding', color: '#ffd6e0' },
  Wellbeing: { icon: 'HeartPulse', color: '#d4f3ef' },
}
/** Shown as tiles on the home and Explore pages at first. */
export const FEATURED_CATEGORY_DEFAULTS = ['Education', 'Animals & Nature', 'Music & Dance', 'Stories', 'Fun & Crafts', 'Sports & Health']
