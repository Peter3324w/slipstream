import assert from 'node:assert/strict'
import { test, beforeEach } from 'node:test'
import { mkdtempSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

// auth.ts imports a value through the @shared alias, which plain node can't
// resolve; bundle it once.
const out = join(mkdtempSync(join(tmpdir(), 'slipstream-auth-')), 'auth.mjs')
await build({
  entryPoints: ['src/main/auth.ts'], bundle: true, platform: 'node', format: 'esm', outfile: out,
  alias: { '@shared': './src/shared' }, logLevel: 'silent'
})
const auth = await import(pathToFileURL(out).href)

// A reversible stand-in for DPAPI, so the token file really gets written.
const encryptor = {
  isAvailable: () => true,
  encrypt: (plain) => Buffer.from(plain, 'utf8'),
  decrypt: (data) => data.toString('utf8')
}

let dir
async function signedInNearExpiry(_t, refreshToken = 'r1') {
  dir = mkdtempSync(join(tmpdir(), 'slipstream-auth-data-'))
  auth.__reset()
  auth.initAuth(dir, () => {}, encryptor)
  await auth.loadClientId()
  // Restore a stored session that is about to lapse.
  mkdirSync(join(dir, 'auth'), { recursive: true })
  writeFileSync(join(dir, 'auth', 'tokens.bin'), JSON.stringify({
    accessToken: 'a0', refreshToken, expiresAt: Date.now() + 60_000,
    user: { id: '1', login: 'peter', display: 'Peter' }, scopes: ['chat:read', 'user:read:follows']
  }))
}
const tokenFile = () => join(dir, 'auth', 'tokens.bin')

beforeEach(() => auth.__reset())

test('a refresh rotates the token and saves the new one to disk', async (t) => {
  await signedInNearExpiry(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ access_token: 'a1', refresh_token: 'r2', expires_in: 14400 })))
  await auth.restoreSession() // near expiry: refreshes once
  assert.equal(auth.status().state, 'signed_in')
  assert.equal((await auth.accessToken())?.token, 'a1')
  assert.equal(JSON.parse(readFileSync(tokenFile(), 'utf8')).refreshToken, 'r2')
})

test('concurrent refresh() calls make exactly one request', async (t) => {
  await signedInNearExpiry(t)
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed') })
  await auth.restoreSession() // offline: refresh fails, session kept
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    await new Promise((r) => setTimeout(r, 20))
    if (calls > 1) return new Response(JSON.stringify({ status: 400, message: 'Invalid refresh token' }), { status: 400 })
    return new Response(JSON.stringify({ access_token: 'a1', refresh_token: 'r2', expires_in: 14400 }))
  })
  const results = await Promise.all([auth.refresh(), auth.refresh(), auth.accessToken()])
  assert.equal(calls, 1)
  assert.equal(results[0], true); assert.equal(results[1], true)
  assert.equal(auth.status().state, 'signed_in')
  assert.ok(existsSync(tokenFile()))
})

test('offline at launch keeps the session and its file', async (t) => {
  await signedInNearExpiry(t)
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('fetch failed') })
  await auth.restoreSession()
  assert.equal(auth.status().state, 'signed_in')
  assert.ok(existsSync(tokenFile()))
  // The access token has not lapsed, so chat can still use it.
  assert.equal((await auth.accessToken())?.token, 'a0')
})

test('a Twitch 5xx keeps the session', async (t) => {
  await signedInNearExpiry(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ status: 503, message: 'unavailable' }), { status: 503 }))
  await auth.restoreSession()
  assert.equal(auth.status().state, 'signed_in')
  assert.ok(existsSync(tokenFile()))
})

test('Twitch refusing the refresh token does sign out', async (t) => {
  await signedInNearExpiry(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ status: 400, message: 'Invalid refresh token' }), { status: 400 }))
  await auth.restoreSession()
  assert.equal(auth.status().state, 'error')
  assert.equal(existsSync(tokenFile()), false)
})
