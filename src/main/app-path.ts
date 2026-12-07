import { join, normalize, sep } from 'node:path'

/** Apart from app-protocol.ts so it runs, and is tested, without Electron. */

export const APP_SCHEME = 'app'
export const APP_HOST = 'slipstream'

/** The file under `root` a request names, or null if it points anywhere else. */
export function resolveAppPath(root: string, requestUrl: string): string | null {
  let url: URL
  let path: string
  try {
    url = new URL(requestUrl)
    path = decodeURIComponent(url.pathname)
  } catch {
    return null
  }
  if (url.protocol !== `${APP_SCHEME}:` || url.host !== APP_HOST || path.includes('\0')) return null
  const base = normalize(root)
  const file = normalize(join(base, path === '/' ? 'index.html' : path))
  return file.startsWith(base + sep) ? file : null
}
