import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanList, forPage, loadMoreApps, moreAppsSource, iconToData, BUILTIN, FRESH_MS, CAVE_URL, CACHE_VERSION } from '../src/shared/more-apps.mjs'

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

test('forPage leaves this app and Coming soon out, and puts Out now first', () => {
  const list = forPage([entry('s', 'soon'), entry('me'), entry('b', 'beta'), entry('o')], 'me')
  assert.deepEqual(list.map((a) => a.slug), ['o', 'b'])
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
  assert.deepEqual(r.apps.map((a) => a.slug), ['myspoti']) // Stilly is Coming soon: saved, not shown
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

test('offline is set only when the Cave could not be reached', async () => {
  const fresh = { v: CACHE_VERSION, fetchedAt: 1_000_000_000 - 1000, apps: [entry('playtime')] }
  assert.equal((await loadMoreApps('x', io({ cache: fresh }))).offline, false)
  assert.equal((await loadMoreApps('x', io())).offline, false)
  assert.equal((await loadMoreApps('x', io({ fail: true }))).offline, true)
})

test('the page gets an answer at once, without waiting on the network', async () => {
  let release
  const t = io()
  const slow = t.fetch
  t.fetch = (url) => (url.endsWith('/api/apps') ? new Promise((ok) => (release = () => ok(slow(url)))) : slow(url))
  const src = moreAppsSource('x', t)
  const first = await src.list()
  assert.equal(first.source, 'builtin')
  assert.equal(first.stale, true)
  assert.equal(first.offline, false)
  const fresh = src.list('fresh')
  release()
  const r = await fresh
  assert.equal(r.source, 'live')
  assert.equal(r.stale, false)
})

test('a fresh saved copy answers at once and starts no fetch', async () => {
  const t = io({ cache: { v: CACHE_VERSION, fetchedAt: 1_000_000_000 - 1000, apps: [entry('playtime')] } })
  const r = await moreAppsSource('x', t).list()
  assert.equal(r.stale, false)
  assert.equal(t.calls.length, 0)
})

test('callers share one fetch', async () => {
  const t = io()
  const src = moreAppsSource('x', t)
  await Promise.all([src.list(), src.list('fresh'), src.warm()])
  assert.equal(t.calls.filter((u) => u.endsWith('/api/apps')).length, 1)
})

test('the built-in list carries every logo, so a first run offline still looks right', () => {
  for (const a of BUILTIN) assert.ok(a.logoData || a.iconData, a.slug)
  assert.ok(BUILTIN.some((a) => a.stage === 'beta'))
})
