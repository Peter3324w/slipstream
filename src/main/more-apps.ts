import { app, ipcMain } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { moreAppsSource, type MoreAppsMode, type MoreAppsResult } from '../shared/more-apps.mjs'

/* The More apps sheet's list (src/shared/more-apps.mjs): fetched here, where
   the page's CSP doesn't apply, and kept in userData for offline use. The
   sheet gets an answer at once and the fresh list when it lands; a fetch
   shortly after launch means it usually opens on a fresh copy.
   CAVE_URL=http://localhost:3055 points a dev run at a local Cave. */
const SELF = 'slipstream'
const WARM_AFTER_MS = 20_000

export function initMoreApps(): void {
  const file = join(app.getPath('userData'), 'more-apps.json')
  const source = moreAppsSource(SELF, {
    // Node's fetch, as the rest of this app's main process uses (twitch.ts).
    fetch: (url: string, init?: { signal?: AbortSignal }) => fetch(url, init),
    readCache: (): unknown => JSON.parse(readFileSync(file, 'utf8')),
    writeCache: (c: unknown): void => writeFileSync(file, JSON.stringify(c)),
    now: () => Date.now(),
    caveUrl: !app.isPackaged ? process.env.CAVE_URL : undefined
  })
  ipcMain.handle('moreApps:list', (_e, mode?: MoreAppsMode): Promise<MoreAppsResult> => source.list(mode))
  setTimeout(() => void source.warm(), WARM_AFTER_MS)
}
