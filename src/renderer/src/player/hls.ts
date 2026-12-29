import Hls from 'hls.js/light'

export interface QualityLevel {
  /** Index into hls.levels. */
  index: number
  /** Twitch's own name where we can recover it: "720p60", "audio_only". */
  label: string
  height: number | null
  bitrate: number
}

export interface PlayerEvents {
  onLevels: (levels: QualityLevel[]) => void
  onLevelSwitch: (index: number) => void
  onError: (message: string) => void
  /** The signed URLs inside the manifest expired; the caller should re-resolve. */
  onStale: () => void
}

/**
 * Seconds of already-played video hls.js keeps around for rewinding.
 *
 * This is the ceiling on rewinding and on how far a pause can fall behind live,
 * and it is a real ceiling: MSE keeps the back buffer in RAM and Chromium throws
 * QuotaExceededError past a few minutes at 1080p60. Raising this is not free - it
 * is the memory number this project is being judged on.
 */
export const BACK_BUFFER_SECONDS = 120

/**
 * How far behind the newest segment a live channel is played. All of it is
 * downloaded ahead of the picture, so this is also how long the connection can
 * drop before anything freezes. Twitch's playlist only lists the last 28s, which
 * is the ceiling; the few seconds left over are the time to fetch the first one.
 */
export const LIVE_CUSHION_SECONDS = 24

/**
 * Fatal network errors in a row before the player says so instead of trying again,
 * when nothing has ever arrived. hls.js has already retried each request by the
 * time one is fatal, so this is a request that will never succeed, which used to
 * look like a VOD loading forever.
 */
const MAX_NETWORK_FAILURES = 3

/**
 * Once video has arrived the requests are known to be good, so a failure is the
 * connection. Three strikes there took about 9 seconds and threw away a buffer
 * that would have outlasted the drop; keep trying for this long instead.
 */
const DROPPED_LINE_PATIENCE_MS = 120_000
const RETRY_DELAY_MS = 2_000

/**
 * Twitch names its renditions on the EXT-X-MEDIA lines, not on EXT-X-STREAM-INF,
 * so hls.js does not surface them. Join them back via the VIDEO group id, which
 * appears on both. Falls back to height when a channel serves something unusual.
 */
function namesByGroup(master: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const line of master.split('\n')) {
    if (!line.startsWith('#EXT-X-MEDIA:')) continue
    const group = /GROUP-ID="([^"]*)"/.exec(line)?.[1]
    const name = /NAME="([^"]*)"/.exec(line)?.[1]
    if (group && name) out.set(group, name)
  }
  return out
}

/** Stable Twitch rendition identity; signed URLs and playlist order can change. */
function renditionKey(attrs: Record<string, string>): string {
  return JSON.stringify(['VIDEO', 'CODECS', 'RESOLUTION', 'FRAME-RATE'].map((key) => attrs[key] ?? ''))
}

function renditionUrls(master: string): Map<string, string> {
  const urls = new Map<string, string>()
  let attrs: Record<string, string> | null = null
  for (const raw of master.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('#EXT-X-STREAM-INF:')) {
      attrs = {}
      // Quoted CODECS values contain commas, so splitting on commas is unsafe.
      for (const match of line.slice(line.indexOf(':') + 1).matchAll(/([\w-]+)=(?:"([^"]*)"|([^,]*))/g)) {
        attrs[match[1]] = match[2] ?? match[3]
      }
    } else if (attrs && line && !line.startsWith('#')) {
      // Twitch's resolved master contains absolute HTTPS rendition URLs.
      if (attrs.VIDEO && /^https:\/\//i.test(line)) urls.set(renditionKey(attrs), line)
      attrs = null
    }
  }
  return urls
}

export class Player {
  private hls: Hls | null = null
  private objectUrl: string | null = null
  private staleReported = false
  private networkFailures = 0
  /** When the last segment arrived; null until the first one of this load. */
  private lastSegmentAt: number | null = null
  private retryTimer: ReturnType<typeof setTimeout> | undefined

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly events: PlayerEvents,
    /**
     * Small (a multi-view tile): pick the rendition that fits the tile rather
     * than the best one, and keep only seconds of video in memory, since up to
     * nine of these run at once and none of them can be rewound.
     */
    private readonly small = false
  ) {}

  static get supported(): boolean {
    return Hls.isSupported()
  }

  /** `startAt` resumes a VOD where it was; left out, hls.js picks the start. */
  load(masterPlaylist: string, startAt?: number): void {
    this.destroy()
    this.staleReported = false
    this.networkFailures = 0
    this.lastSegmentAt = null

    const hls = new Hls({
      enableWorker: true,
      backBufferLength: this.small ? 6 : BACK_BUFFER_SECONDS,
      ...(this.small
        ? { maxBufferLength: 8, maxMaxBufferLength: 12 }
        : { liveSyncDuration: LIVE_CUSHION_SECONDS }),
      // Twitch is plain HLS, not LL-HLS; asking for low-latency mode only adds work.
      lowLatencyMode: false,
      // Start on the highest rendition rather than ramping up from 160p.
      startLevel: -1,
      capLevelToPlayerSize: this.small,
      ...(startAt !== undefined && startAt >= 0 ? { startPosition: startAt } : {})
    })
    this.hls = hls

    const names = namesByGroup(masterPlaylist)

    hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
      const levels: QualityLevel[] = data.levels.map((lvl, index) => {
        const group = (lvl.attrs as Record<string, string> | undefined)?.VIDEO
        const label =
          (group && names.get(group)) ||
          (lvl.height ? `${lvl.height}p${lvl.attrs?.['FRAME-RATE'] ? Math.round(Number(lvl.attrs['FRAME-RATE'])) : ''}` : 'audio only')
        return { index, label, height: lvl.height ?? null, bitrate: lvl.bitrate }
      })
      this.events.onLevels(levels)
      void this.video.play().catch(() => {
        /* autoplay can be refused; the play button is still there */
      })
    })

    hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => this.events.onLevelSwitch(data.level))

    hls.on(Hls.Events.FRAG_LOADED, () => {
      this.networkFailures = 0
      this.lastSegmentAt = Date.now()
    })

    hls.on(Hls.Events.ERROR, (_e, data) => {
      // 403/404 on a playlist means the signed token aged out. main has to
      // do the token dance again; hls.js cannot recover from this on its own.
      const status = data.response?.code
      if ((status === 403 || status === 404) && !this.staleReported) {
        this.staleReported = true
        this.events.onStale()
        return
      }
      if (!data.fatal) return

      switch (data.type) {
        case Hls.ErrorTypes.NETWORK_ERROR:
          if (this.lastSegmentAt === null) {
            if (++this.networkFailures < MAX_NETWORK_FAILURES) {
              hls.startLoad()
              break
            }
          } else if (Date.now() - this.lastSegmentAt < DROPPED_LINE_PATIENCE_MS) {
            this.retryLater()
            break
          }
          this.events.onError(`Could not reach the video (${data.details}). Check the connection and try again.`)
          this.destroy()
          break
        case Hls.ErrorTypes.MEDIA_ERROR:
          hls.recoverMediaError()
          break
        default:
          this.events.onError(data.details || 'Playback failed.')
          this.destroy()
      }
    })

    const blob = new Blob([masterPlaylist], { type: 'application/vnd.apple.mpegurl' })
    this.objectUrl = URL.createObjectURL(blob)
    hls.loadSource(this.objectUrl)
    hls.attachMedia(this.video)
  }

  /** Load again in a moment. What is already buffered keeps playing meanwhile. */
  private retryLater(): void {
    clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => this.hls?.startLoad(), RETRY_DELAY_MS)
  }

  /**
   * The re-resolve onStale asked for did not get through. Without this the expired
   * URLs are never reported again, and the stream stops for good at the end of
   * the buffer: retrying them brings the same 403, which asks once more.
   */
  refreshFailed(): void {
    if (!this.hls) return
    this.staleReported = false
    this.retryLater()
  }

  /** -1 restores automatic bitrate selection. */
  setLevel(index: number): void {
    if (this.hls) this.hls.currentLevel = index
  }

  /** Renew signed live URLs without detaching MSE or throwing away the DVR. */
  renewLiveUrls(masterPlaylist: string): boolean {
    const hls = this.hls
    if (!hls?.levels.length) return false
    const urls = renditionUrls(masterPlaylist)
    const replacements = hls.levels.map((level) => urls.get(renditionKey(level.attrs)))
    // Validate every rendition first: never leave ABR using a mix of old and new tokens.
    if (replacements.some((url) => !url)) return false

    clearTimeout(this.retryTimer)
    hls.stopLoad()
    hls.levels.forEach((level, index) => {
      level.url[0] = replacements[index]!
      // Renew immediately, even if the next regular playlist poll is not due.
      if (level.details) level.details.requestScheduled = -1
    })
    this.staleReported = false
    this.networkFailures = 0
    // Keep the existing level details (segment timeline), SourceBuffers and pause state.
    // startLoad enables buffering before requesting the playlist. Pause at that
    // request so its immediate tick cannot download an expired fragment from
    // the retained details; LEVEL_UPDATED means fresh details have been merged.
    hls.once(Hls.Events.LEVEL_LOADING, () => hls.pauseBuffering())
    hls.once(Hls.Events.LEVEL_UPDATED, () => hls.resumeBuffering())
    hls.startLoad(this.video.currentTime, true)
    return true
  }

  get currentLevel(): number {
    return this.hls?.currentLevel ?? -1
  }

  /**
   * The scrubbable window: everything still held in the SourceBuffer.
   *
   * `start` is not zero and does not stay put - hls.js trims to backBufferLength,
   * so the floor crawls forward as the stream runs. The bar has to be drawn
   * against this moving window, not against a fixed duration.
   *
   * On a live channel `end` is where LIVE means, the cushion's distance behind the
   * newest segment. Going past it only trades the cushion for freezes.
   */
  seekableWindow(): { start: number; end: number; current: number } {
    const s = this.video.seekable
    const b = this.video.buffered
    const start = s.length ? s.start(0) : b.length ? b.start(0) : 0
    const end = s.length ? s.end(s.length - 1) : b.length ? b.end(b.length - 1) : 0
    const current = this.video.currentTime
    const live = this.livePosition()
    return { start, end: live === null ? end : Math.max(current, Math.min(end, live)), current }
  }

  seekTo(time: number): void {
    const { start, end } = this.seekableWindow()
    // Clamp inside the window; seeking past the live edge stalls the demuxer.
    this.video.currentTime = Math.min(end, Math.max(start, time))
  }

  /**
   * Wall-clock ms of the frame on screen, from the segments'
   * EXT-X-PROGRAM-DATE-TIME. Null before the first dated segment, or with none.
   */
  playingDate(): number | null {
    return this.hls?.playingDate?.getTime() ?? null
  }

  /** Where a live channel is meant to be playing. Null for a VOD, or before a playlist. */
  private livePosition(): number | null {
    return this.hls?.latestLevelDetails?.live ? this.hls.liveSyncPosition : null
  }

  /** Never to the last buffered frame: with nothing ahead of it, any hiccup freezes. */
  seekToLive(): void {
    const { end, current } = this.seekableWindow()
    if (end > current) this.video.currentTime = end
  }

  /**
   * Stop and let go of everything the stream holds: the hls.js instance, its
   * buffered segments and the decoder. Leaves a black, empty element behind.
   */
  stop(): void {
    this.destroy()
    this.video.pause()
    this.video.removeAttribute('src')
    this.video.load()
  }

  destroy(): void {
    clearTimeout(this.retryTimer)
    this.hls?.destroy()
    this.hls = null
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl)
      this.objectUrl = null
    }
  }
}
