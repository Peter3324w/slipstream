/**
 * The one place VOD playback needs the app to bend, and how far it bends.
 *
 * Measured against a live VOD (summit1g 2888339949, 14h):
 *
 * |                | master            | media playlist     | segments           |
 * | live           | no ACAO           | `*`                | `*`                |
 * | VOD            | no ACAO           | **none**           | **none**, 403 OPTIONS |
 *
 * Live works because `*.playlist.ttvnw.net` and `*.hls.ttvnw.net` both send
 * `access-control-allow-origin: *`, so main only has to fetch the master (see
 * ResolvedStream.masterPlaylist) and the renderer reads everything below it
 * directly. VODs come off a plain CloudFront distribution - the host differs per
 * VOD - that sends no CORS headers at all, so the renderer cannot read a single
 * segment it fetched itself. The master trick is not enough one level down.
 *
 * The alternatives were relaying every segment through main over IPC, or a custom
 * protocol doing the same: both put megabytes a second of copying on the hot path
 * of the one app whose whole point is not doing that. So instead the response gets
 * the header it is missing - for exactly one directory, the one the VOD being
 * watched lives in, revoked as soon as another is resolved. Each tab (a "slot")
 * holds its own grant, so a VOD in one tab keeps playing while another tab
 * changes channel.
 *
 * Nothing here opens a door the renderer did not already have: it can request
 * these URLs today, it just cannot read the answer. The scope is the narrow part.
 */

/** Per tab: absolute URL prefixes - the directory each media playlist sits in. */
const grants = new Map<string, string[]>()

/**
 * Register the CDN directory this VOD streams from, read off its master playlist.
 *
 * Every media playlist URI in a Twitch master is absolute, and the segments sit
 * beside their playlist as relative names (`0.mp4`), so the directory covers the
 * whole VOD and nothing else.
 */
export function allowVod(masterPlaylist: string, alsoBeside: string[] = [], slot = 'main'): void {
  const next = new Set<string>()
  // `alsoBeside` is for files the VOD needs that the master does not name - the
  // seek-preview sheets, which live in a directory of their own.
  for (const line of [...masterPlaylist.split('\n'), ...alsoBeside]) {
    const uri = line.trim()
    if (!uri.startsWith('https://')) continue
    try {
      const url = new URL(uri)
      next.add(url.origin + url.pathname.slice(0, url.pathname.lastIndexOf('/') + 1))
    } catch {
      // A line that is not a URL is not our business.
    }
  }
  grants.set(slot, [...next])
}

/** Whether a URL is on the CDN the renderer's CSP reaches. See csp.ts. */
export function onVodCdn(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('.cloudfront.net')
  } catch {
    return false
  }
}

/** Called when a tab's playback stops, so its grant does not outlive what needed it. */
/** Every tab's grants: the page reloaded, so none of those tabs exist now. */
export function clearAllVodAccess(): void {
  grants.clear()
}

export function clearVodAccess(slot = 'main'): void {
  grants.delete(slot)
}

export function vodRequestAllowed(url: string): boolean {
  for (const prefixes of grants.values()) if (prefixes.some((prefix) => url.startsWith(prefix))) return true
  return false
}

/**
 * True when the master points somewhere the renderer's CSP does not reach, which
 * would otherwise show up as a player that never starts. See csp.ts.
 */
export function vodOutsideCdn(slot = 'main'): string | null {
  for (const prefix of grants.get(slot) ?? []) {
    const host = new URL(prefix).hostname
    if (!host.endsWith('.cloudfront.net')) return host
  }
  return null
}
