import assert from 'node:assert/strict'
import { before, describe, test } from 'node:test'
import { createApp } from '../server/app.js'
import { createTestDb, type Db } from '../server/db.js'
import { parseVideoLink } from '../shared/catalog.js'
import { seedDatabase } from '../server/seed.js'

process.env.ADMIN_EMAIL = 'cms@test.local'
process.env.ADMIN_PASSWORD = 'correct-horse-battery'

let db: Db
let app: ReturnType<typeof createApp>
let cookie = ''

const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await app.request(`/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const setCookie = res.headers.get('set-cookie')
  if (setCookie?.startsWith('kt_cms=')) cookie = setCookie.split(';')[0]
  return { status: res.status, json: (await res.json()) as any }
}

before(async () => {
  db = await createTestDb()
  app = createApp(async () => db)
})

describe('public API', () => {
  test('health reports the storage', async () => {
    const { status, json } = await call('GET', '/health')
    assert.equal(status, 200)
    assert.equal(json.ok, true)
  })

  test('catalog returns seeded videos, shorts and categories with links', async () => {
    const { json } = await call('GET', '/catalog')
    assert.equal(json.videos.length, 50)
    assert.equal(json.shorts.length, 44)
    const sources = new Set([...json.videos, ...json.shorts].map((v: any) => v.source))
    assert.deepEqual([...sources].sort(), ['dailymotion', 'tiktok', 'vimeo', 'youtube'])
    const tiktok = json.shorts.find((v: any) => v.source === 'tiktok')
    assert.match(tiktok.embedUrl, /^https:\/\/www\.tiktok\.com\/player\/v1\/\d+$/)
    assert.match(tiktok.url, /^https:\/\/www\.tiktok\.com\/@\w+\/video\/\d+$/)
    const vimeo = json.videos.find((v: any) => v.source === 'vimeo')
    assert.match(vimeo.thumbnail, /^https:\/\/i\.vimeocdn\.com\//)
    assert.ok(json.categories.includes('Science'))
    const short = json.shorts[0]
    assert.match(short.url, /^https:\/\/www\.youtube\.com\/shorts\//)
    assert.match(short.embedUrl, /^https:\/\/www\.youtube\.com\/embed\//)
  })

  test('videos can be filtered and searched', async () => {
    const science = await call('GET', '/videos?kind=short&category=Science')
    assert.ok(science.json.total > 0)
    assert.ok(science.json.items.every((v: any) => v.kind === 'short' && v.category === 'Science'))
    const search = await call('GET', '/videos?q=numberblocks')
    assert.ok(search.json.items.length > 0)
    assert.equal((await call('GET', '/videos?age=99')).status, 400)
  })
})

describe('CMS API', () => {
  test('requires sign-in', async () => {
    assert.equal((await call('GET', '/admin/videos')).status, 401)
  })

  test('rejects a wrong password, accepts the right one', async () => {
    assert.equal((await call('POST', '/admin/login', { email: 'cms@test.local', password: 'nope' })).status, 401)
    const ok = await call('POST', '/admin/login', { email: 'CMS@test.local', password: 'correct-horse-battery' })
    assert.equal(ok.status, 200)
    assert.ok(cookie)
    assert.equal((await call('GET', '/admin/me')).json.admin.email, 'cms@test.local')
  })

  test('blocks cross-site writes', async () => {
    const res = await call('POST', '/admin/categories', { name: 'Evil' }, { origin: 'https://evil.example', host: 'kidstube.app' })
    assert.equal(res.status, 403)
  })

  test('adds an Instagram reel, edits, drafts and deletes it', async () => {
    const created = await call('POST', '/admin/videos', { url: 'https://www.instagram.com/reel/ABCdef123/?igsh=x', title: 'Fun reel', category: 'Funny', age: '6-8' })
    assert.equal(created.status, 201)
    assert.equal(created.json.source, 'instagram')
    assert.equal(created.json.kind, 'short')
    assert.equal(created.json.url, 'https://www.instagram.com/reel/ABCdef123/')
    const dup = await call('POST', '/admin/videos', { url: 'instagram.com/reel/ABCdef123', title: 'Again', category: 'Funny', age: '6-8' })
    assert.equal(dup.status, 409)

    const id = created.json.id
    const edited = await call('PATCH', `/admin/videos/${id}`, { title: 'Funny reel', status: 'draft', homeRows: ['fun'] })
    assert.equal(edited.json.title, 'Funny reel')
    assert.deepEqual(edited.json.homeRows, ['fun'])
    // drafts are hidden from the public catalog
    assert.equal((await call('GET', `/videos/${id}`)).status, 404)
    await call('PATCH', `/admin/videos/${id}`, { status: 'published' })
    assert.equal((await call('GET', `/videos/${id}`)).status, 200)

    assert.equal((await call('DELETE', `/admin/videos/${id}`)).status, 200)
    assert.equal((await call('GET', `/videos/${id}`)).status, 404)
  })

  test('validates input', async () => {
    assert.equal((await call('POST', '/admin/videos', { url: 'https://example.com/x', title: 'x', category: 'Funny', age: '6-8' })).status, 400)
    assert.equal((await call('POST', '/admin/videos', { url: 'https://youtu.be/aaaaaaaaaaa', title: 'x', category: 'Nope', age: '6-8' })).status, 400)
    assert.equal((await call('POST', '/admin/videos', { url: 'https://youtu.be/aaaaaaaaaaa', title: '', category: 'Funny', age: '6-8' })).status, 400)
  })

  test('manages categories, renaming moves videos with it', async () => {
    assert.equal((await call('POST', '/admin/categories', { name: 'Robots' })).status, 201)
    assert.equal((await call('POST', '/admin/categories', { name: 'robots' })).status, 409)
    const v = await call('POST', '/admin/videos', { url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', title: 'Robot', category: 'Robots', age: '9-12' })
    assert.equal(v.status, 201)
    assert.equal((await call('DELETE', '/admin/categories/Robots')).status, 409)
    assert.equal((await call('PATCH', '/admin/categories/Robots', { name: 'Robotics' })).status, 200)
    assert.equal((await call('GET', `/videos/${v.json.id}`)).json.category, 'Robotics')
    await call('DELETE', `/admin/videos/${v.json.id}`)
    assert.equal((await call('DELETE', '/admin/categories/Robotics')).status, 200)
  })

  test('dashboard stats and activity', async () => {
    const { json } = await call('GET', '/admin/stats')
    assert.equal(json.totals.shorts, 44)
    assert.ok(json.activity.some((a: any) => a.action === 'video.create'))
  })

  test('logout ends the session', async () => {
    await call('POST', '/admin/logout')
    cookie = cookie.replace(/=.*/, '=gone')
    assert.equal((await call('GET', '/admin/me')).status, 401)
  })
})

describe('links and starter content', () => {
  test('understands links from every platform', () => {
    const cases: [string, string, string, boolean][] = [
      ['https://www.youtube.com/watch?v=PRwOBRpCxdY', 'youtube', 'PRwOBRpCxdY', false],
      ['youtube.com/shorts/n3k51_yt6D8?feature=share', 'youtube', 'n3k51_yt6D8', true],
      ['https://www.instagram.com/reel/ABCdef123/?igsh=x', 'instagram', 'ABCdef123', true],
      ['https://www.tiktok.com/@sesamestreet/video/7428602724100459818?lang=en', 'tiktok', '7428602724100459818', true],
      ['https://www.tiktok.com/embed/v2/7428602724100459818', 'tiktok', '7428602724100459818', true],
      ['https://vimeo.com/359281775', 'vimeo', '359281775', false],
      ['https://vimeo.com/channels/staffpicks/359281775', 'vimeo', '359281775', false],
      ['https://player.vimeo.com/video/359281775?h=abc', 'vimeo', '359281775', false],
      ['https://www.dailymotion.com/video/x88ozx2_science-bubbles', 'dailymotion', 'x88ozx2', false],
      ['https://dai.ly/x88ozx2', 'dailymotion', 'x88ozx2', false],
    ]
    for (const [link, source, id, isShort] of cases) {
      const parsed = parseVideoLink(link)
      assert.ok(parsed, link)
      assert.equal(parsed.source, source, link)
      assert.equal(parsed.externalId, id, link)
      assert.equal(parsed.isShort, isShort, link)
    }
    assert.equal(parseVideoLink('https://example.com/video/1'), null)
    assert.equal(parseVideoLink('https://www.tiktok.com/@someone'), null)
  })

  test('adds the new platforms to a database that already had the first catalog', async () => {
    const old = await createTestDb()
    await old.query(`delete from videos where source <> 'youtube'`)
    await old.query(`delete from seed_batches where name = 'v2-more-platforms'`)
    await seedDatabase(old)
    const [{ n }] = await old.query<{ n: number }>(`select count(*)::int as n from videos where source <> 'youtube'`)
    assert.equal(n, 24)
    // a deleted starter item is not added back
    await old.query(`delete from videos where external_id = 'x88ozx2'`)
    await seedDatabase(old)
    assert.equal((await old.query(`select 1 from videos where external_id = 'x88ozx2'`)).length, 0)
  })
})
