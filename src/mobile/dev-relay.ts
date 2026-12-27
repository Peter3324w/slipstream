/**
 * Dev server only: lets a phone's browser play what the Android app plays.
 *
 * Twitch's video hosts do not all allow a web page to read them. In the app
 * MainActivity fetches those hosts natively; here the dev server does it (the
 * matching half is in vite.mobile.config.ts). main.ts installs this only in
 * dev, so none of it is in the build.
 */
export const RELAY_PATH = '/__twitch-relay'

export function isVideoHost(url: URL): boolean {
  return url.protocol === 'https:' && (url.hostname.endsWith('.ttvnw.net') || url.hostname.endsWith('.cloudfront.net'))
}

/** The host goes in the path, so a VOD playlist's relative segment names still resolve. */
function relayed(input: string | URL): string | URL {
  const url = new URL(input, location.href)
  return isVideoHost(url) ? `${RELAY_PATH}/${url.host}${url.pathname}${url.search}` : input
}

export function installDevRelay(): void {
  const plainFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = (input, init) => plainFetch(input instanceof Request ? input : relayed(input), init)

  // hls.js loads playlists and segments over XHR.
  XMLHttpRequest.prototype.open = new Proxy(XMLHttpRequest.prototype.open, {
    apply: (open, xhr, [method, url, ...rest]) => Reflect.apply(open, xhr, [method, relayed(url), ...rest])
  })
}
