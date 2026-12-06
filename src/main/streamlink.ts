import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join, delimiter } from 'node:path'
import { promisify } from 'node:util'
import type { ResolveResult, ResolvedStream, Storyboard } from '@shared/types'
import { parseChannelInput } from '@shared/channel'
import { channelExistence, liveMaster, vodInfo, vodMaster, vodStoryboard } from './twitch'
import { allowVod, clearVodAccess, onVodCdn, vodOutsideCdn } from './vod-access'

const run = promisify(execFile)

const IS_WIN = process.platform === 'win32'
const EXE = IS_WIN ? 'streamlink.exe' : 'streamlink'

/**
 * Resolution can take a while on a cold DNS cache; it is not a hung process. A VOD
 * measured 23s on a tethered line, which left 30s too little room. The renderer
 * gives up at 60, so this stays under it.
 */
const RESOLVE_TIMEOUT_MS = 45_000

let cachedBin: string | null | undefined

/**
 * Find streamlink without ever hardcoding a user directory — this repo is public.
 *   1. SLIPSTREAM_STREAMLINK override
 *   2. anything on PATH
 *   3. the winget install location, derived from %LOCALAPPDATA%
 *
 * Note we cannot just pass "streamlink" to execFile: on Windows, execFile without
 * a shell does not apply PATHEXT, so a bare name never resolves to the .exe.
 */
export function findStreamlink(): string | null {
  if (cachedBin !== undefined) return cachedBin

  const override = process.env.SLIPSTREAM_STREAMLINK
  if (override && existsSync(override)) return (cachedBin = override)

  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!dir) continue
    const candidate = join(dir, EXE)
    if (existsSync(candidate)) return (cachedBin = candidate)
  }

  if (IS_WIN && process.env.LOCALAPPDATA) {
    const winget = join(process.env.LOCALAPPDATA, 'Programs', 'Streamlink', 'bin', EXE)
    if (existsSync(winget)) return (cachedBin = winget)
  }

  return (cachedBin = null)
}

export async function streamlinkVersion(): Promise<string | null> {
  const bin = findStreamlink()
  if (!bin) return null
  try {
    const { stdout } = await run(bin, ['--version'], { timeout: 10_000 })
    return stdout.trim().replace(/^streamlink\s+/i, '')
  } catch {
    return null
  }
}

interface StreamlinkStream {
  type: string
  url: string
  master?: string
  headers?: Record<string, string>
}

interface StreamlinkJson {
  error?: string
  plugin?: string
  metadata?: { id?: string; author?: string; title?: string; category?: string }
  streams?: Record<string, StreamlinkStream>
}

/**
 * streamlink says "No playable streams found on this URL" for an offline channel
 * AND for one that does not exist, so that one message has to be disambiguated
 * elsewhere. If the lookup cannot answer, we say so rather than guessing.
 */
async function classify(message: string, login: string): Promise<ResolveResult & { ok: false }> {
  const m = message.toLowerCase()

  if (m.includes('no playable streams') || m.includes('unable to find channel') || m.includes('404')) {
    switch (await channelExistence(login)) {
      case 'missing':
        return { ok: false, reason: 'not_found', message: `There is no channel called "${login}".` }
      case 'live':
      case 'offline':
        return { ok: false, reason: 'offline', message: `${login} is not live right now.` }
      default:
        return {
          ok: false,
          reason: 'offline',
          message: `${login} is not live right now - or there is no such channel.`
        }
    }
  }

  return { ok: false, reason: 'error', message }
}

/** The one streamlink call, with its JSON recovered from a non-zero exit. */
async function askStreamlink(bin: string, url: string): Promise<StreamlinkJson | Error> {
  try {
    const { stdout } = await run(bin, ['--json', url], {
      timeout: RESOLVE_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true
    })
    return JSON.parse(stdout) as StreamlinkJson
  } catch (err) {
    // streamlink exits non-zero for an offline channel but still prints its JSON.
    const stdout = (err as { stdout?: string }).stdout
    if (stdout) {
      try {
        return JSON.parse(stdout) as StreamlinkJson
      } catch {
        /* fall through to the error */
      }
    }
    // A kill by the timeout reads as a bare "Command failed: <path> --json <url>".
    if ((err as { killed?: boolean }).killed)
      return new Error(`streamlink did not answer within ${RESOLVE_TIMEOUT_MS / 1000} seconds. Check the connection and try again.`)
    return err as Error
  }
}

/** Every stream entry carries the same master URL; take the first that has one. */
async function fetchMaster(streams: Record<string, StreamlinkStream>): Promise<string | Error> {
  const withMaster = Object.values(streams).find((s) => typeof s.master === 'string' && s.master)
  if (!withMaster?.master) return new Error('streamlink returned no master playlist.')
  try {
    const res = await fetch(withMaster.master, {
      headers: withMaster.headers ?? {},
      signal: AbortSignal.timeout(15_000)
    })
    if (!res.ok) throw new Error(`master playlist responded ${res.status}`)
    return await res.text()
  } catch (err) {
    return new Error(`Could not fetch the playlist: ${(err as Error).message}`)
  }
}

/**
 * A finished broadcast. Same resolve as a channel - streamlink takes the video URL
 * and returns a master the same way - but the renderer cannot read what that master
 * points at until the CDN directory is allowed, which is why this registers it.
 * See vod-access.ts for the measurement behind that.
 */
export async function resolveVod(id: string, slot = 'main', stillWanted: () => boolean = () => true): Promise<ResolveResult> {
  // The quick way first; twitch.ts has the timings that made it the first way.
  const [direct, { info, storyboard }] = await Promise.all([vodMaster(id), vodDetails(id)])

  let master = direct
  let meta: NonNullable<StreamlinkJson['metadata']> = {}

  if (master === null) {
    if (info?.restricted) return classifyVod('', true)

    const bin = findStreamlink()
    if (!bin)
      return {
        ok: false,
        reason: 'streamlink_missing',
        message: 'streamlink was not found. Install it with:  winget install --id Streamlink.Streamlink'
      }

    const parsed = await askStreamlink(bin, `https://www.twitch.tv/videos/${id}`)
    if (parsed instanceof Error) return classifyVod(parsed.message, false)
    if (parsed.error) return classifyVod(parsed.error, false)

    const fetched = await fetchMaster(parsed.streams ?? {})
    if (fetched instanceof Error) return { ok: false, reason: 'error', message: fetched.message }
    master = fetched
    meta = parsed.metadata ?? {}
  }

  // The tab may have closed or moved on while this resolved; granting now would
  // leave the CDN open for nothing (or replace the newer VOD's grant).
  if (!stillWanted()) return { ok: false, reason: 'error', message: 'Playback changed while resolving the stream.' }
  allowVod(master, storyboard?.sheets, slot)

  // Said here, because the alternative is a player that sits on a black frame.
  const stray = vodOutsideCdn(slot)
  if (stray) {
    clearVodAccess(slot)
    return {
      ok: false,
      reason: 'error',
      message: `Twitch is serving that VOD from ${stray}, which Slipstream does not know how to reach yet.`
    }
  }

  return {
    ok: true,
    stream: {
      kind: 'vod',
      video: {
        id,
        durationSeconds: info?.lengthSeconds ?? null,
        recordedAt: info?.recordedAt ?? null,
        storyboard
      },
      channel: {
        id: meta.id ?? id,
        // streamlink reports a display name; only the lookup knows the login.
        login: info?.login ?? '',
        author: info?.display ?? meta.author ?? '',
        title: info?.title || meta.title || '',
        category: info?.category || meta.category || ''
      },
      masterPlaylist: master,
      resolvedAt: Date.now()
    }
  }
}

/**
 * The metadata lookup, and the seek-preview index it points at. Chained rather
 * than separate so the index rides inside the time the master is being fetched.
 * Sheets anywhere but the VOD CDN are dropped: the renderer could not load them.
 */
async function vodDetails(id: string): Promise<{
  info: Awaited<ReturnType<typeof vodInfo>>
  storyboard: Storyboard | null
}> {
  const info = await vodInfo(id)
  const found = info?.seekPreviews ? await vodStoryboard(info.seekPreviews) : null
  return { info, storyboard: found && found.sheets.every(onVodCdn) ? found : null }
}

function classifyVod(message: string, restricted: boolean): ResolveResult & { ok: false } {
  const m = message.toLowerCase()
  if (restricted || m.includes('403') || m.includes('forbidden') || m.includes('unauthorized'))
    return {
      ok: false,
      reason: 'restricted',
      message: 'That VOD is subscriber-only, so Twitch will not serve it to an anonymous viewer.'
    }
  if (m.includes('no playable streams') || m.includes('unable to find') || m.includes('404'))
    return {
      ok: false,
      reason: 'not_found',
      message: 'There is no such VOD. Twitch deletes them after 7, 14 or 60 days depending on the channel.'
    }
  return { ok: false, reason: 'error', message }
}

/**
 * Ask Twitch directly first, then streamlink for everything it knows about a
 * channel; either way the master playlist body is fetched here in main (see the
 * note on ResolvedStream.masterPlaylist).
 */
export async function resolveChannel(input: string): Promise<ResolveResult> {
  const login = parseChannelInput(input)
  if (!login)
    return { ok: false, reason: 'invalid_channel', message: 'That does not look like a channel name.' }

  // The quick way first; twitch.ts has the timings that made it the first way.
  const direct = await liveMaster(login)
  if (direct?.state === 'missing')
    return { ok: false, reason: 'not_found', message: `There is no channel called "${login}".` }
  if (direct?.state === 'offline')
    return { ok: false, reason: 'offline', message: `${login} is not live right now.` }
  if (direct?.state === 'live')
    return {
      ok: true,
      stream: { kind: 'live', channel: direct.meta, masterPlaylist: direct.master, resolvedAt: Date.now() }
    }

  const bin = findStreamlink()
  if (!bin)
    return {
      ok: false,
      reason: 'streamlink_missing',
      message: 'streamlink was not found. Install it with:  winget install --id Streamlink.Streamlink'
    }

  const parsed = await askStreamlink(bin, `https://twitch.tv/${login}`)
  if (parsed instanceof Error) return classify(parsed.message, login)
  if (parsed.error) return classify(parsed.error, login)

  const masterPlaylist = await fetchMaster(parsed.streams ?? {})
  if (masterPlaylist instanceof Error)
    return { ok: false, reason: 'error', message: masterPlaylist.message }

  const meta = parsed.metadata ?? {}
  const stream: ResolvedStream = {
    kind: 'live',
    channel: {
      id: meta.id ?? '',
      login,
      author: meta.author ?? login,
      title: meta.title ?? '',
      category: meta.category ?? ''
    },
    masterPlaylist,
    resolvedAt: Date.now()
  }
  return { ok: true, stream }
}
