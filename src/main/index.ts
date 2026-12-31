import { app, shell, BrowserWindow, Menu, ipcMain, safeStorage, session } from 'electron'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type {
  AppInfo,
  AuthStatus,
  ChannelSummary,
  EmoteProvider,
  EmoteSet,
  MemorySample,
  ResolveResult,
  VodChatPage,
  VodSummary
} from '@shared/types'
import { EMOTE_PROVIDERS } from '@shared/types'
import { parseChannelInput, parseWatchInput } from '@shared/channel'
import { resolveChannel, resolveVod, streamlinkVersion } from './streamlink'
import { clearAllVodAccess, clearVodAccess, vodRequestAllowed } from './vod-access'
import { contentSecurityPolicy, VOD_CDN } from './csp'
import { APP_ORIGIN, APP_URL, registerAppScheme, serveApp } from './app-protocol'
import { fetchEmotes, setEmoteCacheDir } from './emotes'
import { channelSummaries, channelVods, vodComments } from './twitch'
import { addFavourite, listFavourites, removeFavourite, setFavouritesDir } from './favourites'
import { initSupport, markWatched } from './support'
import { initMoreApps } from './more-apps'
import {
  accessToken,
  beginDeviceFlow,
  cancelDeviceFlow,
  followedLive,
  initAuth,
  loadClientId,
  pendingRefresh,
  restoreSession,
  setClientId,
  signOut,
  status as authStatus
} from './auth'

const __dirname_ = fileURLToPath(new URL('.', import.meta.url))
const isDev = !app.isPackaged
/** Per tab ("slot"): a counter that makes an older resolve discard itself. */
const resolveVersion = new Map<string, number>()

/** A tab id from the renderer; anything odd falls back to the single-view slot. */
function slotOf(value: unknown): string {
  return typeof value === 'string' && /^[\w-]{1,64}$/.test(value) ? value : 'main'
}

/**
 * The page is being replaced (a reload, or the renderer crashed): every tab it
 * had is gone, and the new ones come back with new ids. Drop what main kept
 * for the old ones.
 */
function forgetAllTabs(): void {
  // Bumped, so any resolve still in flight for an old tab discards itself.
  for (const [slot, version] of resolveVersion) resolveVersion.set(slot, version + 1)
  clearAllVodAccess()
}

/**
 * Windows groups taskbar buttons and attributes notifications by this id. Without
 * it an unpackaged run is just "electron.exe", which is also why the dev window
 * shows Electron's own icon.
 */
const APP_ID = 'com.slipstream.app'
app.setAppUserModelId(APP_ID)

// This is a video player. Chromium's gesture requirement exists for web pages that
// ambush you with sound; here the user pressed Watch, which IS the gesture.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

/**
 * Dev only, loopback only. Lets the real UI be driven over CDP, which is the
 * only way to check behaviour that a browser tab cannot reach - anything behind
 * the preload bridge. If the port is taken the devtools server simply does not
 * start; it is a convenience, so it must never stop the app launching.
 */
registerAppScheme()

// Only on request: an open port lets any local program run code in the window
// and read the Twitch login. Never in a packaged build.
const debugPort = process.env.SLIPSTREAM_DEBUG_PORT?.trim()
if (!app.isPackaged && debugPort && /^\d{2,5}$/.test(debugPort)) {
  app.commandLine.appendSwitch('remote-debugging-port', debugPort)
}

const WINDOW_BACKGROUND = '#0B0B0F'

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 760,
    minWidth: 780,
    minHeight: 460,
    show: false,
    backgroundColor: WINDOW_BACKGROUND,
    title: 'Slipstream',
    // A packaged build takes its taskbar icon from the .exe itself; this is
    // what gives the dev run the same one instead of Electron's default.
    ...(isDev ? { icon: join(__dirname_, '../../build/icon.ico') } : {}),
    autoHideMenuBar: true,
    // The renderer places window controls inside its floating titlebar.
    frame: false,
    webPreferences: {
      preload: join(__dirname_, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // No text inputs worth checking, and the dictionary is a few MB we would
      // rather not pay for in a project whose entire premise is the memory number.
      spellcheck: false
    }
  })

  /**
   * `ready-to-show` avoids a white flash, but it is an optimisation and it does
   * not always arrive: after a --watch restart the renderer painted and the
   * window stayed hidden, with the process alive and the page reachable over
   * CDP. The app looked closed while running.
   *
   * A window that never appears is a total failure; a window that appears a
   * frame early is a cosmetic flash. So take the flash, and reveal on whichever
   * of three signals lands first.
   */
  const reveal = (): void => {
    if (!win.isDestroyed() && !win.isVisible()) win.show()
  }
  win.once('ready-to-show', reveal)
  win.webContents.once('did-finish-load', reveal)
  const failsafe = setTimeout(reveal, 4000)
  win.on('closed', () => clearTimeout(failsafe))
  const sendWindowState = (): void => {
    win.webContents.send('window:maximized', win.isMaximized())
  }
  win.on('maximize', sendWindowState)
  win.on('unmaximize', sendWindowState)

  // This app never navigates. Anything that tries is either a mistake or hostile.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('did-start-navigation', (details) => {
    if (details.isMainFrame && !details.isSameDocument) forgetAllTabs()
  })
  win.webContents.on('render-process-gone', () => forgetAllTabs())

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    // Its own scheme, not file:// - see app-protocol.ts.
    win.loadURL(APP_URL)
  }
  return win
}

/**
 * Response headers, for the two things that have to be decided per response.
 *
 * Registered in dev as well as in a build, because the CORS grant below is what
 * makes a VOD playable and dev is where it gets tested.
 */
/**
 * What a page may ask the browser for. Slipstream needs fullscreen (the
 * player, multi-view tiles) and writing to the clipboard (copying the sign-in
 * code); nothing else - no camera, microphone, location, notifications, screen
 * capture, USB, serial, MIDI or HID. Electron grants requests it is not told
 * about, so everything else is refused here, for every page in the window.
 */
const ALLOWED_PERMISSIONS = new Set(['fullscreen', 'clipboard-sanitized-write'])

function denyPermissions(): void {
  const s = session.defaultSession
  s.setPermissionRequestHandler((_contents, permission, callback) => callback(ALLOWED_PERMISSIONS.has(permission)))
  s.setPermissionCheckHandler((_contents, permission) => ALLOWED_PERMISSIONS.has(permission))
  s.setDevicePermissionHandler(() => false)
  s.setDisplayMediaRequestHandler((_request, callback) => callback({}))
}

function applyResponseHeaders(): void {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...details.responseHeaders }

    // Twitch's VOD CDN sends no access-control-allow-origin, so the renderer can
    // fetch a segment and then not be allowed to read it. Granted for the one
    // directory the current VOD lives in; vod-access.ts has the measurements.
    if (vodRequestAllowed(details.url)) {
      delete headers['access-control-allow-origin']
      delete headers['Access-Control-Allow-Origin']
      headers['Access-Control-Allow-Origin'] = ['*']
    }

    if (!isDev) headers['Content-Security-Policy'] = [contentSecurityPolicy()]

    callback({ responseHeaders: headers })
  })
}

/**
 * The CSP has to name the whole VOD CDN (csp.ts says why), so this is what keeps
 * the renderer to the one directory it was given: any other request to that CDN
 * is cancelled before it leaves.
 */
function guardVodCdn(): void {
  session.defaultSession.webRequest.onBeforeRequest({ urls: [`${VOD_CDN}/*`] }, (details, callback) =>
    callback({ cancel: !vodRequestAllowed(details.url) })
  )
}

/**
 * Twitch's video servers refuse (403) any request whose Origin is not a web
 * page's: "app://slipstream" and "null" both fail, no Origin at all passes. They
 * answer every request with Access-Control-Allow-Origin: *, so dropping our
 * Origin costs nothing and the page still reads the answer. Only for the video
 * hosts, and only our own Origin.
 */
function dropAppOrigin(): void {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://*.ttvnw.net/*', `${VOD_CDN}/*`] },
    (details, callback) => {
      const headers = { ...details.requestHeaders }
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === 'origin' && (headers[key] === APP_ORIGIN || headers[key] === 'null')) delete headers[key]
      }
      callback({ requestHeaders: headers })
    }
  )
}

function registerWindowIpc(): void {
  ipcMain.handle('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.handle('window:toggleMaximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win?.isMaximized()) win.unmaximize()
    else win?.maximize()
  })
  ipcMain.handle('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })
  ipcMain.handle('window:isMaximized', (event) =>
    BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  )
}

function registerAuthIpc(): void {
  ipcMain.handle('auth:status', (): AuthStatus => authStatus())
  ipcMain.handle('auth:begin', (): Promise<AuthStatus> => beginDeviceFlow())
  ipcMain.handle('auth:cancel', (): AuthStatus => {
    cancelDeviceFlow()
    return authStatus()
  })
  ipcMain.handle('auth:signOut', (): Promise<AuthStatus> => signOut())
  ipcMain.handle('auth:setClientId', (_e, value: unknown): Promise<AuthStatus> => {
    if (typeof value !== 'string') return Promise.resolve(authStatus())
    return setClientId(value)
  })

  /**
   * The chat socket lives in the renderer, so the token has to cross once per
   * connect. It is fetched fresh each time and never kept there, which keeps the
   * long-lived copy in main behind the OS keystore. Moving the IRC connection
   * itself into main would remove the crossing entirely; noted, not done.
   */
  ipcMain.handle('auth:chatCredentials', () => accessToken())

  /** Followed channels live now, as the favourites' summaries; null signed out. */
  ipcMain.handle('follows:live', async (): Promise<ChannelSummary[] | null> => {
    const logins = await followedLive().catch(() => null)
    if (!logins) return null
    return logins.length ? channelSummaries(logins) : []
  })
}

function registerIpc(): void {
  const resolveStream = async (input: unknown, slotValue: unknown): Promise<ResolveResult> => {
    const slot = slotOf(slotValue)
    if (typeof input !== 'string')
      return { ok: false, reason: 'invalid_channel', message: 'Expected a channel name.' }

    const target = parseWatchInput(input)
    if (!target)
      return {
        ok: false,
        reason: 'invalid_channel',
        message: 'That does not look like a channel name or a VOD link.'
      }

    // A live channel needs no CDN grant, and leaving the last VOD's one in place
    // would outlive what asked for it.
    const version = (resolveVersion.get(slot) ?? 0) + 1
    resolveVersion.set(slot, version)
    if (target.kind === 'channel') {
      clearVodAccess(slot)
      return resolveChannel(target.login)
    }
    return resolveVod(target.id, slot, () => version === resolveVersion.get(slot))
  }
  ipcMain.handle('stream:resolve', async (_e, input: unknown, slotValue: unknown): Promise<ResolveResult> => {
    const result = await resolveStream(input, slotValue)
    // Something played: a watching day, for when the support card is due.
    if (result.ok) markWatched()
    return result
  })

  ipcMain.handle('stream:release', async (_e, slotValue: unknown): Promise<void> => {
    const slot = slotOf(slotValue)
    // Bumped, not deleted: a resolve still in flight for this tab must see that
    // it is stale. Slot names are random per tab, so the map grows by one small
    // entry per tab opened - not worth a second bookkeeping path.
    resolveVersion.set(slot, (resolveVersion.get(slot) ?? 0) + 1)
    clearVodAccess(slot)
  })

  ipcMain.handle(
    'emotes:fetch',
    async (_e, channel: unknown, providers: unknown): Promise<EmoteSet> => {
      const empty: EmoteSet = { emotes: {}, counts: { '7tv': 0, bttv: 0, ffz: 0 }, errors: [] }
      const login = typeof channel === 'string' ? parseChannelInput(channel) : null
      if (!login) return { ...empty, errors: ['bad channel'] }

      // Never trust the renderer's list; take only names we know.
      const wanted = Array.isArray(providers)
        ? EMOTE_PROVIDERS.filter((p) => providers.includes(p))
        : EMOTE_PROVIDERS
      if (!wanted.length) return empty

      try {
        return await fetchEmotes(login, wanted as EmoteProvider[])
      } catch (err) {
        // Emotes are a nicety; chat must keep working without them.
        return { ...empty, errors: [(err as Error).message] }
      }
    }
  )

  ipcMain.handle('channels:vods', (_e, login: unknown): Promise<VodSummary[]> => {
    const parsed = typeof login === 'string' ? parseChannelInput(login) : null
    return parsed ? channelVods(parsed) : Promise.resolve([])
  })

  ipcMain.handle('vod:comments', (_e, id: unknown, offset: unknown): Promise<VodChatPage> => {
    const empty: VodChatPage = { messages: [], nextOffset: 0, hasMore: false, bytes: 0, failed: true }
    if (typeof id !== 'string' || !/^\d{1,15}$/.test(id)) return Promise.resolve(empty)
    return vodComments(id, typeof offset === 'number' && Number.isFinite(offset) ? offset : 0)
  })

  ipcMain.handle('favourites:list', (): Promise<string[]> => listFavourites())
  ipcMain.handle('favourites:add', (_e, login: unknown): Promise<string[]> =>
    typeof login === 'string' ? addFavourite(login) : listFavourites()
  )
  ipcMain.handle('favourites:remove', (_e, login: unknown): Promise<string[]> =>
    typeof login === 'string' ? removeFavourite(login) : listFavourites()
  )
  ipcMain.handle('channels:summaries', (_e, logins: unknown): Promise<ChannelSummary[]> => {
    if (!Array.isArray(logins)) return Promise.resolve([])
    return channelSummaries(logins.filter((l): l is string => typeof l === 'string').slice(0, 200))
  })

  ipcMain.handle('app:info', async (): Promise<AppInfo> => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    streamlink: await streamlinkVersion()
  }))

  /**
   * The measurement the README promises: per process, not one summary number.
   * workingSetSize is reported in kilobytes.
   */
  ipcMain.handle('app:memory', (): MemorySample[] =>
    app.getAppMetrics().map((m) => ({
      pid: m.pid,
      type: m.type,
      bytes: (m.memory?.workingSetSize ?? 0) * 1024
    }))
  )
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null)
    serveApp(join(__dirname_, '../renderer'), () => contentSecurityPolicy())
    // The pause recording is gone; its folder from older versions goes too.
    void rm(join(app.getPath('userData'), 'temporary-recording'), { recursive: true, force: true }).catch(() => undefined)
    setEmoteCacheDir(app.getPath('userData'))
    setFavouritesDir(app.getPath('userData'))
    await initSupport(app.getPath('userData'))
    initMoreApps()

    let lastAuthState: AuthStatus['state'] | null = null
    initAuth(
      app.getPath('userData'),
      (status) => {
        for (const win of BrowserWindow.getAllWindows()) win.webContents.send('auth:changed', status)
        // Approving the code happens in the browser; once Twitch accepts it,
        // bring Slipstream back to the front instead of leaving the user there.
        if (status.state === 'signed_in' && lastAuthState === 'pending') {
          const win = BrowserWindow.getAllWindows()[0]
          if (win) {
            if (win.isMinimized()) win.restore()
            win.focus()
          }
        }
        lastAuthState = status.state
      },
      {
        isAvailable: () => safeStorage.isEncryptionAvailable(),
        encrypt: (plain) => safeStorage.encryptString(plain),
        decrypt: (data) => safeStorage.decryptString(data)
      }
    )
    await loadClientId()
    await restoreSession()

    denyPermissions()
    applyResponseHeaders()
    dropAppOrigin()
    guardVodCdn()
    registerIpc()
    registerAuthIpc()
    registerWindowIpc()
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  // Closed in the middle of renewing the sign-in: the reply holds the only copy
  // of the new token, so give it a few seconds to arrive and be saved.
  let waited = false
  app.on('will-quit', (event) => {
    const refresh = pendingRefresh()
    if (!refresh || waited) return
    waited = true
    event.preventDefault()
    void Promise.race([refresh, new Promise((done) => setTimeout(done, 8000))]).finally(() => app.quit())
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
