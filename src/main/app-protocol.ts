import { protocol } from 'electron'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { APP_HOST, APP_SCHEME, resolveAppPath } from './app-path'

/*
 * The built window is served from app://slipstream/, not file://.
 *
 * A page loaded from file:// gets Electron's extra file privileges, and the
 * CSP's 'self' then covers every file on the disk: had anything ever managed to
 * run script in the window, it could have read any file the user can. Served
 * from its own scheme, 'self' is this one folder, the page is an ordinary
 * secure origin, and the grantFileProtocolExtraPrivileges fuse can be off (see
 * electron-builder.yml).
 *
 * Only the files of the built renderer can be reached; anything outside that
 * folder, or a malformed path, is a 404. The CSP travels with every response
 * here, since a custom scheme's responses are not guaranteed to pass through
 * the session's header hook.
 */

export { APP_SCHEME } from './app-path'
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`
export const APP_URL = `${APP_ORIGIN}/index.html`

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm'
}

/** Before app ready: the scheme has to be known when the session is created. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }
  ])
}

export function serveApp(root: string, csp: () => string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const file = resolveAppPath(root, request.url)
    const type = file ? TYPES[extname(file).toLowerCase()] : undefined
    if (!file || !type) return new Response('Not found', { status: 404 })
    try {
      return new Response(await readFile(file), {
        headers: {
          'Content-Type': type,
          'Content-Security-Policy': csp(),
          'X-Content-Type-Options': 'nosniff'
        }
      })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}
