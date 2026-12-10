/* The More apps page: Peter's other apps, as listed on Peter's Cave.

   The list comes from the Cave's /api/apps (built from the site's own app
   list), so a new app shows up here without an update. The main process
   fetches it, turns each logo into a data: URL (the page may only show
   images from itself) and keeps the last good copy on disk. Offline, or
   when the Cave can't be reached, the page shows that copy, and on a first
   run with no copy at all, BUILTIN below.

   This file is the same in every app (Kinora, Swift Downloader, Slipstream,
   Screen Color, PlayTime). Change it in one, copy it to the rest. */

export const CAVE_URL = 'https://peters-cave.vercel.app'

/** A fresh copy is used as is; an older one is shown while a new one loads. */
export const FRESH_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 8000
const LOGO_MAX_BYTES = 256 * 1024
const ICON_MAX_CHARS = 8 * 1024
/* Bumped when the cached shape changes, so an older copy is fetched again. */
export const CACHE_VERSION = 2
const STAGES = ['out', 'beta', 'soon']

export const STAGE_LABELS = { out: 'Out now', beta: 'In beta', soon: 'Coming soon' }

/* For a first run with no internet. Kept short: the live list replaces it. */
export const BUILTIN = [
  { slug: 'playtime', name: 'PlayTime', stage: 'out', platform: 'Windows', tagline: 'Tracks every hour you play across every launcher, then turns your sessions into stats, streaks and achievements.' },
  { slug: 'video-library', name: 'Kinora', stage: 'out', platform: 'Windows', tagline: 'Every movie and show on your PC in one place, with covers, and it remembers exactly where you stopped.' },
  { slug: 'swift-downloader', name: 'Swift Downloader', stage: 'out', platform: 'Windows', tagline: 'Catch downloads and videos from your browser, pick a quality, and resume downloads even after their links expire.' },
  { slug: 'screen-color', name: 'Screen Color', stage: 'out', platform: 'Windows', tagline: 'Adjust your desktop’s saturation, contrast and warmth, then keep your favourite look a click away in the tray.' },
  { slug: 'slipstream', name: 'Slipstream', stage: 'out', platform: 'Windows', tagline: 'A lightweight desktop Twitch client, so you can watch without a heavy browser tab.' }
].map((a) => ({ ...a, logo: null, logoData: null, iconData: null, page: `${CAVE_URL}/apps/${a.slug}`, download: null }))

/* https only, except a local Cave in development (CAVE_URL=http://localhost:3055). */
const onHost = (url, hosts) => {
  try {
    const u = new URL(url)
    const local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')
    return (u.protocol === 'https:' || local) && hosts.includes(u.hostname)
  } catch {
    return false
  }
}
/* The app's icon as the Cave draws it (plain SVG markup). It's only ever
   used as a CSS mask, where scripts can't run; anything odd is dropped. */
export function iconToData(svg) {
  if (typeof svg !== 'string' || svg.length > ICON_MAX_CHARS || !/^<svg[\s>]/.test(svg)) return null
  if (/<script|<foreignObject|\son\w+=|href=/i.test(svg)) return null
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Keep only well-formed entries with links this app is willing to open. */
export function cleanList(json, caveUrl = CAVE_URL) {
  if (!json || !Array.isArray(json.apps)) return null
  const cave = new URL(caveUrl).hostname
  const linkOk = (url) => onHost(url, [cave, 'github.com'])
  const apps = []
  for (const a of json.apps) {
    const slug = text(a?.slug, 60)
    const name = text(a?.name, 60)
    if (!/^[a-z0-9-]+$/.test(slug) || !name || !STAGES.includes(a.stage) || !linkOk(a.page)) continue
    apps.push({
      slug,
      name,
      stage: a.stage,
      platform: text(a.platform, 30),
      tagline: text(a.tagline, 240),
      page: a.page,
      download: a.download && linkOk(a.download) ? a.download : null,
      logo: a.logo && onHost(a.logo, [cave]) ? a.logo : null,
      logoData: null,
      iconData: iconToData(a.icon)
    })
  }
  return apps.length ? apps : null
}

/** What the page shows: this app left out, Out now first. */
export function forPage(apps, self) {
  return apps
    .filter((a) => a.slug !== self)
    .sort((x, y) => STAGES.indexOf(x.stage) - STAGES.indexOf(y.stage))
}

async function fetchWithTimeout(fetchImpl, url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetchImpl(url, { signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function logoToData(fetchImpl, url) {
  const res = await fetchWithTimeout(fetchImpl, url)
  if (!res.ok) return null
  const type = (res.headers.get('content-type') || '').split(';')[0].trim()
  if (!/^image\/(png|svg\+xml|webp|jpeg)$/.test(type)) return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > LOGO_MAX_BYTES) return null
  return `data:${type};base64,${buf.toString('base64')}`
}

function readSaved(io) {
  let cache = null
  try {
    cache = io.readCache()
  } catch {}
  return cache && cache.v === CACHE_VERSION && Array.isArray(cache.apps) && cache.apps.length ? cache : null
}

/**
 * Fetches the list (or uses a fresh saved copy) and waits for it.
 * io = { fetch, readCache(): object|null, writeCache(object), now(): number, caveUrl? }
 * Returns { apps, source: 'live' | 'cache' | 'builtin', fetchedAt, offline, stale }:
 * offline is true only when the Cave couldn't be reached.
 * Never throws: a failed fetch falls back to the cache, then BUILTIN.
 */
export async function loadMoreApps(self, io, { force = false } = {}) {
  const cached = readSaved(io)
  const now = io.now()
  if (cached && !force && now - cached.fetchedAt < FRESH_MS) {
    return { apps: forPage(cached.apps, self), source: 'cache', fetchedAt: cached.fetchedAt, offline: false, stale: false }
  }
  try {
    const caveUrl = io.caveUrl || CAVE_URL
    const res = await fetchWithTimeout(io.fetch, `${caveUrl}/api/apps`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const apps = cleanList(await res.json(), caveUrl)
    if (!apps) throw new Error('empty list')
    // A logo that hasn't moved is reused from the cache instead of fetched again.
    const old = new Map((cached?.apps || []).map((a) => [a.logo, a.logoData]))
    await Promise.all(
      apps.map(async (a) => {
        if (!a.logo || a.slug === self) return
        a.logoData = old.get(a.logo) || (await logoToData(io.fetch, a.logo).catch(() => null))
      })
    )
    const next = { v: CACHE_VERSION, fetchedAt: now, apps }
    try {
      io.writeCache(next)
    } catch {}
    return { apps: forPage(apps, self), source: 'live', fetchedAt: now, offline: false, stale: false }
  } catch {
    if (cached) return { apps: forPage(cached.apps, self), source: 'cache', fetchedAt: cached.fetchedAt, offline: true, stale: false }
    return { apps: forPage(BUILTIN, self), source: 'builtin', fetchedAt: null, offline: true, stale: false }
  }
}

/**
 * What the main process hands the page; one per app. list(mode):
 *   'now' (default) answers at once, never waiting on the network: a fresh
 *         saved copy, or else the saved copy (BUILTIN on a first run) marked
 *         stale while a refresh runs in the background.
 *   'fresh' waits for that refresh; the page asks for it after a stale answer.
 *   'force' fetches again, for Try again.
 * Only one fetch runs at a time; callers share it. warm() fetches early, at
 * startup, so the page usually opens on a fresh copy.
 */
export function moreAppsSource(self, io) {
  let running = null
  const refresh = (force) => {
    if (!running) running = loadMoreApps(self, io, { force }).finally(() => (running = null))
    return running
  }
  return {
    async list(mode) {
      if (mode === 'force') return refresh(true)
      if (mode === 'fresh') return refresh(false)
      const saved = readSaved(io)
      if (saved && io.now() - saved.fetchedAt < FRESH_MS) {
        return { apps: forPage(saved.apps, self), source: 'cache', fetchedAt: saved.fetchedAt, offline: false, stale: false }
      }
      refresh(false)
      return saved
        ? { apps: forPage(saved.apps, self), source: 'cache', fetchedAt: saved.fetchedAt, offline: false, stale: true }
        : { apps: forPage(BUILTIN, self), source: 'builtin', fetchedAt: null, offline: false, stale: true }
    },
    warm: () => refresh(false)
  }
}
