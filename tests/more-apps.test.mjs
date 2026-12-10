import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanList, forPage, loadMoreApps, iconToData, BUILTIN, FRESH_MS, CAVE_URL, CACHE_VERSION } from '../src/shared/more-apps.mjs'

const entry = (slug, stage = 'out', extra = {}) => ({
  slug,
  name: slug.toUpperCase(),
  stage,
  tagline: 't',
  platform: 'Windows',
  page: `${CAVE_URL}/apps/${slug}`,
  logo: `${CAVE_URL}/${slug}/logo.svg`,
  download: null,
  ...extra
})

const response = (body, { ok = true, type = 'application/json' } = {}) => ({
  ok,
  status: ok ? 200 : 500,
  headers: { get: () => type },
  json: async () => body,
  arrayBuffer: async () => new TextEncoder().encode('<svg/>').buffer
})

function io({ cache = null, fail = false, apps = [entry('playtime'), entry('stilly', 'soon'), entry('myspoti', 'beta')] } = {}) {
  const calls = []
  let written = null
  return {
    calls,
    written: () => written,
    now: () => 1_000_000_000,
    readCache: () => cache,
    writeCache: (c) => (written = c),
    fetch: async (url) => {
      calls.push(url)
      if (fail) throw new Error('offline')
      if (url.endsWith('/api/apps')) return response({ apps })
      return response(null, { type: 'image/svg+xml' })
    }
  }
}

test('cleanList drops bad entries and links to other sites', () => {
  const apps = cleanList({
    apps: [
      entry('ok'),
      entry('Bad Slug'),
      entry('nostage', 'later'),
      entry('evil', 'out', { page: 'https://evil.example/apps/evil' }),
      entry('dl', 'out', { download: 'https://evil.example/x.exe', logo: 'https://evil.example/x.svg' }),
      entry('gh', 'out', { download: 'https://github.com/Peter3324w/x/releases/latest' })
    ]
  })
  assert.deepEqual(apps.map((a) => a.slug), ['ok', 'dl', 'gh'])
  assert.equal(apps[1].download, null)
  assert.equal(apps[1].logo, null)
  assert.equal(apps[2].download, 'https://github.com/Peter3324w/x/releases/latest')
})

test('cleanList accepts a local Cave over http only for localhost', () => {
  const local = 'http://localhost:3055'
  assert.equal(cleanList({ apps: [entry('a', 'out', { page: `${local}/apps/a` })] }, local).length, 1)
  assert.equal(cleanList({ apps: [entry('a', 'out', { page: 'http://peters-cave.vercel.app/apps/a' })] }), null)
})

test('forPage leaves this app out and puts Out now first', () => {
  const list = forPage([entry('s', 'soon'), entry('me'), entry('b', 'beta'), entry('o')], 'me')
  assert.deepEqual(list.map((a) => a.slug), ['o', 'b', 's'])
})

test('a fresh cache is used without fetching', async () => {
  const t = io({ cache: { v: CACHE_VERSION, fetchedAt: 1_000_000_000 - 1000, apps: [entry('playtime')] } })
  const r = await loadMoreApps('video-library', t)
  assert.equal(r.source, 'cache')
  assert.equal(t.calls.length, 0)
})

test('a stale cache is refreshed, logos become data URLs, the cache is written', async () => {
  const t = io({ cache: { v: CACHE_VERSION, fetchedAt: 1_000_000_000 - FRESH_MS - 1, apps: [entry('playtime')] } })
  const r = await loadMoreApps('playtime', t)
  assert.equal(r.source, 'live')
  assert.deepEqual(r.apps.map((a) => a.slug), ['myspoti', 'stilly'])
  assert.match(r.apps[0].logoData, /^data:image\/svg\+xml;base64,/)
  assert.equal(t.written().apps.length, 3)
  // The page's own app needs no logo fetch.
  assert.ok(!t.calls.some((u) => u.includes('/playtime/')))
})

test('offline: the old cache, then the built-in list', async () => {
  const stale = { v: CACHE_VERSION, fetchedAt: 1, apps: [entry('playtime')] }
  assert.equal((await loadMoreApps('x', io({ cache: stale, fail: true }))).source, 'cache')
  const r = await loadMoreApps('playtime', io({ fail: true }))
  assert.equal(r.source, 'builtin')
  assert.equal(r.apps.length, BUILTIN.length - 1)
})

test('a broken cache file does not stop the page', async () => {
  const t = io({ fail: true })
  t.readCache = () => {
    throw new Error('bad json')
  }
  assert.equal((await loadMoreApps('playtime', t)).source, 'builtin')
})

test('icons become data URLs; anything that could run is dropped', () => {
  assert.match(iconToData('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>'), /^data:image\/svg\+xml;base64,/)
  assert.equal(iconToData('<svg><script>alert(1)</script></svg>'), null)
  assert.equal(iconToData('<svg onload="x()"></svg>'), null)
  assert.equal(iconToData('<svg><use href="https://evil.example/a.svg#x"/></svg>'), null)
  assert.equal(iconToData('<div></div>'), null)
  assert.equal(iconToData(null), null)
})

test('a cache from before icons is fetched again', async () => {
  const t = io({ cache: { fetchedAt: 1_000_000_000 - 1000, apps: [entry('playtime')] } })
  assert.equal((await loadMoreApps('x', t)).source, 'live')
})
