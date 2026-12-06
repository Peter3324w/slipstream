/** Contract between the main process and the renderer. Keep it serialisable. */

export interface ChannelMeta {
  /** Twitch stream id, not the user id. */
  id: string
  /** Lowercased channel name, as typed. */
  login: string
  /** Display name, e.g. "xQc". */
  author: string
  title: string
  category: string
}

export interface ResolvedStream {
  /**
   * A finished broadcast plays by the same path but behaves differently: the
   * playlist carries EXT-X-ENDLIST, so it has a real duration and seeks anywhere,
   * and there is no live edge to jump to.
   */
  kind: 'live' | 'vod'
  /** Set for a VOD: Twitch's video id, and what it knows about it. */
  video?: {
    id: string
    /** From the playlist where Twitch reports it; null when it did not. */
    durationSeconds: number | null
    /** Epoch ms of the original broadcast. */
    recordedAt: number | null
    /** Frames for the seek preview, when Twitch made any. */
    storyboard?: Storyboard | null
  }
  channel: ChannelMeta
  /**
   * The raw master playlist. The renderer turns this into a Blob URL for hls.js.
   *
   * Why the text and not the URL: usher.ttvnw.net serves the master WITHOUT an
   * `access-control-allow-origin` header, so the renderer cannot fetch it. The
   * per-quality media playlists and the segments DO send `ACAO: *`, and every URI
   * inside the master is absolute, so once hls.js has the manifest body everything
   * downstream loads normally. Main fetches it; Node has no CORS.
   */
  masterPlaylist: string
  /** Epoch ms. The signed URLs inside the manifest expire; we re-resolve on error. */
  resolvedAt: number
}

/**
 * Twitch's own seek previews for a VOD: a fixed number of frames spread evenly
 * across the broadcast, packed into a few sprite sheets.
 *
 * Frame `i` is the picture at `i * interval` seconds. It sits on sheet
 * `floor(i / (cols * rows))`, at column `i % cols` and row `floor(i / cols) % rows`.
 * The interval stretches with the VOD - a 13 hour broadcast gets one frame every
 * four minutes - so this shows where you are going, not the exact frame.
 */
export interface Storyboard {
  /** Seconds between frames. */
  interval: number
  /** How many frames exist in total; the last sheet is usually part empty. */
  count: number
  /** One frame, in pixels. */
  width: number
  height: number
  cols: number
  rows: number
  /** Absolute URLs of the sheets, in order. */
  sheets: string[]
}

export type ResolveFailure =
  | 'offline'
  | 'not_found'
  /** A sub-only VOD, or one Twitch will not serve to an anonymous viewer. */
  | 'restricted'
  | 'streamlink_missing'
  | 'invalid_channel'
  | 'error'

export type ResolveResult =
  | { ok: true; stream: ResolvedStream }
  | { ok: false; reason: ResolveFailure; message: string }

/** A session-only disk recording; its URLs stop working after Stop or app exit. */
export interface DvrStartResult {
  masterPlaylist: string
  startAt: number
}

export interface DvrStatus {
  active: boolean
  bytes: number
  error: string | null
}

/** `slot` is the tab asking; the recording belongs to one tab at a time. */
export interface DvrApi {
  start: (rendition: string, programDateTime: number, slot?: string) => Promise<DvrStartResult | null>
  status: (slot?: string) => Promise<DvrStatus>
  position: (mediaSeconds: number, slot?: string) => Promise<void>
  stop: (slot?: string) => Promise<void>
}

export interface AppInfo {
  version: string
  electron: string
  chrome: string
  node: string
  streamlink: string | null
}

/** Per-process memory, for the measurement this whole project exists to make. */
export interface MemorySample {
  pid: number
  type: string
  /** Resident set size in bytes. */
  bytes: number
}

export type EmoteProvider = '7tv' | 'bttv' | 'ffz'

export const EMOTE_PROVIDERS: EmoteProvider[] = ['7tv', 'bttv', 'ffz']

/** One third-party emote, trimmed to what it takes to draw it. */
export interface Emote {
  name: string
  provider: EmoteProvider
  /** Ready to use. Format already chosen per provider - see emotes.ts. */
  url: string
  /** Tried first where it is smaller; falls back to `url` on a decode error. */
  altUrl?: string
  animated: boolean
  /** 0 when the provider does not report it (BTTV). */
  width: number
  height: number
}

export interface EmoteSet {
  emotes: Record<string, Emote>
  counts: Record<EmoteProvider, number>
  /** Non-fatal problems worth surfacing, e.g. a provider being unreachable. */
  errors: string[]
}

/** Scopes requested at sign-in. Read chat, send chat, list who you follow. */
export const AUTH_SCOPES = ['chat:read', 'chat:edit', 'user:read:follows'] as const

export interface TwitchUser {
  id: string
  login: string
  display: string
}

export type AuthState =
  /** No client id configured yet — the app cannot ask Twitch anything. */
  | 'needs_client_id'
  | 'signed_out'
  /** Device flow running: show the code and wait. */
  | 'pending'
  | 'signed_in'
  | 'error'

export interface AuthStatus {
  state: AuthState
  user: TwitchUser | null
  scopes: string[]
  /** Populated while `pending`. */
  userCode: string | null
  verificationUri: string | null
  expiresAt: number | null
  message: string | null
  /** False when the OS gave us no way to encrypt at rest; see auth.ts. */
  persistent: boolean
}

/** A chat message recorded against a VOD, in the shape the log already draws. */
export interface VodChatMessage {
  id: string
  /** Seconds from the start of the VOD - the clock chat replay runs on. */
  offset: number
  login: string
  display: string
  color: string | null
  body: string
  /** Code point offsets, like the IRC tag: see the note in twitch.ts. */
  emotes: { id: string; start: number; end: number }[]
}

export interface VodChatPage {
  messages: VodChatMessage[]
  /**
   * Where to ask from next. Twitch has no usable cursor for anonymous clients,
   * so the next page is requested by offset and the overlap is deduplicated by
   * id - the caller must do that, because a page starts about a second before
   * the offset it was asked for.
   */
  nextOffset: number
  hasMore: boolean
  /** Payload bytes, so replay's cost shows up where the live socket's does. */
  bytes: number
  /** The lookup itself failed; this is not the end of the VOD. */
  failed: boolean
}

/** One past broadcast, trimmed to what it takes to choose one. */
export interface VodSummary {
  id: string
  title: string
  thumbnail: string | null
  game: string | null
  /** Seconds. */
  length: number
  /** Epoch ms of the original broadcast. */
  createdAt: number
  views: number
  /** Subscriber-only: Twitch will not serve it to an anonymous viewer. */
  restricted: boolean
  /**
   * A highlight is an edit someone chose to keep, not the broadcast itself, and
   * the list says which it is looking at rather than quietly mixing the two.
   */
  kind: 'archive' | 'highlight'
}

/** One row in the favourites list. */
export interface ChannelSummary {
  login: string
  display: string
  avatar: string | null
  live: boolean
  viewers: number | null
  /** Epoch ms the current broadcast went live; null when offline or unknown. */
  startedAt?: number | null
  game: string | null
  title: string | null
  /**
   * False when Twitch returned null for this login — no such channel. Null when
   * the lookup itself failed, or has not come back yet: that says nothing about
   * the channel, and must not be shown as if it did.
   */
  exists: boolean | null
}
