import { contextBridge, ipcRenderer } from 'electron'
import type { MoreAppsMode, MoreAppsResult } from '../shared/more-apps.mjs'
import type {
  AppInfo,
  AuthStatus,
  ChannelSummary,
  DvrApi,
  EmoteProvider,
  EmoteSet,
  MemorySample,
  ResolveResult,
  VodChatPage,
  VodSummary
} from '@shared/types'

/**
 * The entire main-process surface the renderer can reach. Deliberately tiny:
 * Named operations only; no arbitrary IPC channels or window methods exposed.
 */
const api = {
  /**
   * A channel name, a twitch.tv link, or a twitch.tv/videos/<id> VOD link.
   * `slot` names the tab, so tabs don't cancel each other's streams.
   */
  resolve: (input: string, slot?: string): Promise<ResolveResult> => ipcRenderer.invoke('stream:resolve', input, slot),
  /** A tab's playback stopped: drop the CORS grant its VOD needed (see main/vod-access.ts). */
  release: (slot?: string): Promise<void> => ipcRenderer.invoke('stream:release', slot),
  dvr: {
    start: (rendition, programDateTime, slot) => ipcRenderer.invoke('dvr:start', rendition, programDateTime, slot),
    status: (slot) => ipcRenderer.invoke('dvr:status', slot),
    position: (mediaSeconds, slot) => ipcRenderer.invoke('dvr:position', mediaSeconds, slot),
    stop: (slot) => ipcRenderer.invoke('dvr:stop', slot)
  } satisfies DvrApi,
  /** One window of a VOD's recorded chat. Paged by offset; dedupe by id. */
  vodComments: (id: string, offset: number): Promise<VodChatPage> =>
    ipcRenderer.invoke('vod:comments', id, offset),
  /** A channel's recent past broadcasts, newest first. Empty if the lookup failed. */
  vods: (login: string): Promise<VodSummary[]> => ipcRenderer.invoke('channels:vods', login),
  fetchEmotes: (channel: string, providers: EmoteProvider[]): Promise<EmoteSet> =>
    ipcRenderer.invoke('emotes:fetch', channel, providers),
  favourites: {
    list: (): Promise<string[]> => ipcRenderer.invoke('favourites:list'),
    add: (login: string): Promise<string[]> => ipcRenderer.invoke('favourites:add', login),
    remove: (login: string): Promise<string[]> => ipcRenderer.invoke('favourites:remove', login),
    summaries: (logins: string[]): Promise<ChannelSummary[]> =>
      ipcRenderer.invoke('channels:summaries', logins)
  },

  /** Live channels the signed-in account follows; null when signed out. Desktop only. */
  follows: {
    live: (): Promise<ChannelSummary[] | null> => ipcRenderer.invoke('follows:live')
  },

  /** The support card: whether it is due, and closing it (see main/support.ts). */
  support: {
    state: (): Promise<{ due: boolean }> => ipcRenderer.invoke('support:state'),
    dismiss: (how?: 'contributed'): Promise<{ due: boolean }> => ipcRenderer.invoke('support:dismiss', how),
    onState: (cb: (state: { due: boolean }) => void): (() => void) => {
      const listener = (_e: unknown, state: { due: boolean }): void => cb(state)
      ipcRenderer.on('support:state', listener)
      return () => ipcRenderer.removeListener('support:state', listener)
    }
  },

  /** Peter's other apps, from the Cave (see main/more-apps.ts). */
  moreApps: {
    list: (mode?: MoreAppsMode): Promise<MoreAppsResult> => ipcRenderer.invoke('moreApps:list', mode)
  },

  appInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),

  windowControls: {
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: (): Promise<void> => ipcRenderer.invoke('window:toggleMaximize'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized'),
    onMaximized: (cb: (maximized: boolean) => void): (() => void) => {
      const handler = (_event: unknown, maximized: boolean): void => cb(maximized)
      ipcRenderer.on('window:maximized', handler)
      return () => ipcRenderer.removeListener('window:maximized', handler)
    }
  },

  auth: {
    status: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:status'),
    begin: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:begin'),
    cancel: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:cancel'),
    signOut: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:signOut'),
    setClientId: (value: string): Promise<AuthStatus> =>
      ipcRenderer.invoke('auth:setClientId', value),
    /** Fetched per connect and never retained in the renderer. */
    chatCredentials: (): Promise<{ token: string; login: string } | null> =>
      ipcRenderer.invoke('auth:chatCredentials'),
    /** Returns an unsubscribe function. */
    onChanged: (cb: (status: AuthStatus) => void): (() => void) => {
      const handler = (_e: unknown, status: AuthStatus): void => cb(status)
      ipcRenderer.on('auth:changed', handler)
      return () => ipcRenderer.removeListener('auth:changed', handler)
    }
  },
  memory: (): Promise<MemorySample[]> => ipcRenderer.invoke('app:memory')
}

// The mobile bridge implements playback/chat but has no desktop window chrome.
export type SlipstreamApi = Omit<typeof api, 'windowControls' | 'dvr' | 'support' | 'follows' | 'moreApps'> & {
  /** The More apps sheet's list; desktop only. */
  moreApps?: typeof api.moreApps
  follows?: typeof api.follows
  windowControls?: typeof api.windowControls
  /** The support card's counts; desktop only. */
  support?: typeof api.support
  /** Temporary disk recording is available in the desktop app. */
  dvr?: DvrApi
}

contextBridge.exposeInMainWorld('slipstream', api)
