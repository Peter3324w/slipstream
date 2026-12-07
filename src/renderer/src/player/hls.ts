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
 * This limits the browser's in-memory rewind buffer: MSE keeps
 * the back buffer in RAM and Chromium throws QuotaExceededError past a few minutes
 * at 1080p60. Raising this is not free — it is the memory number this project is
 * being judged on. Desktop pause history is served separately from temporary disk storage.
 */
export const BACK_BUFFER_SECONDS = 120

/**
 * Fatal network errors in a row before the player says so instead of trying again.
 * hls.js has already retried each request by the time one is fatal, so this is not
 * the patience for a bad connection - it is the line between that and a request
 * that will never succeed, which used to look like a VOD loading forever.
 */
const MAX_NETWORK_FAILURES = 3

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
  private recorded = false
  private recordedNetworkFailure = false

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
  load(masterPlaylist: string, startAt?: number, options: { autoplay?: boolean; recorded?: boolean } = {}): void {
    this.destroy()
    this.staleReported = false
    this.networkFailures = 0
    this.recorded = options.recorded ?? false
    this.recordedNetworkFailure = false

    const hls = new Hls({
      enableWorker: true,
      backBufferLength: this.small ? 6 : BACK_BUFFER_SECONDS,
      ...(this.small ? { maxBufferLength: 8, maxMaxBufferLength: 12 } : {}),
      // Twitch is plain HLS, not LL-HLS; asking for low-latency mode only adds work.
      lowLatencyMode: false,
      // Start on the highest rendition rather than ramping up from 160p.
      startLevel: -1,
      capLevelToPlayerSize: this.small,
      ...(options.recorded ? { liveSyncDurationCount: Number.MAX_SAFE_INTEGER, liveMaxLatencyDurationCount: Infinity, maxBufferLength: 30 } : {}),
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
      if (options.autoplay === false) return
      void this.video.play().catch(() => {
        /* autoplay can be refused; the play button is still there */
      })
    })

    hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => this.events.onLevelSwitch(data.level))

    hls.on(Hls.Events.FRAG_LOADED, () => {
      this.networkFailures = 0
    })

    hls.on(Hls.Events.ERROR, (_e, data) => {
      // 403/404 on a playlist means the signed token aged out. main has to
      // do the token dance again; hls.js cannot recover from this on its own.
      const status = data.response?.code
      if (!options.recorded && (status === 403 || status === 404) && !this.staleReported) {
        this.staleReported = true
        this.events.onStale()
        return
      }
      if (!data.fatal) return

      if (options.recorded) {
        this.recordedNetworkFailure = data.type === Hls.ErrorTypes.NETWORK_ERROR
        this.events.onError(this.recordedNetworkFailure
          ? `Temporary playback stopped (${data.details}). Press Play or seek to retry saved video, or Jump Live.`
          : `Temporary video could not be decoded (${data.details}). Jump Live to return to the stream.`)
        return
      }

      switch (data.type) {
        case Hls.ErrorTypes.NETWORK_ERROR:
          if (++this.networkFailures < MAX_NETWORK_FAILURES) {
            hls.startLoad()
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

  pauseSnapshot(): { rendition: string; programDateTime: number } | null {
    const hls = this.hls
    if (!hls) return null
    // currentLevel is -1 for a moment around a quality switch; the level being
    // loaded is the same stream at another size and names the same moment.
    const level = hls.levels[hls.currentLevel] ?? hls.levels[hls.loadLevel] ?? hls.levels[hls.nextLoadLevel]
    const rendition = level?.attrs.VIDEO
    const date = this.playingDate() ?? this.nearestDate(level?.details?.fragments ?? [])
    return rendition && date !== null ? { rendition, programDateTime: date } : null
  }

  /**
   * hls.js only dates the frame on screen when the segment playing carries its
   * own timestamp tag. When it doesn't, the nearest segment that does, plus the
   * distance from it, names the same moment to well under a second.
   */
  private nearestDate(fragments: { start: number; programDateTime: number | null }[]): number | null {
    const now = this.video.currentTime
    let best: { start: number; programDateTime: number } | null = null
    for (const f of fragments) {
      if (f.programDateTime === null) continue
      if (!best || Math.abs(f.start - now) < Math.abs(best.start - now)) best = { start: f.start, programDateTime: f.programDateTime }
    }
    return best ? best.programDateTime + (now - best.start) * 1000 : null
  }

  suspendLoading(): void { this.hls?.stopLoad() }
  resumeLoading(): void { this.hls?.startLoad(this.video.currentTime, true) }

  /** User initiated retry leaves the retained MSE timeline and recording intact. */
  retryRecordedLoading(): void {
    if (!this.recordedNetworkFailure) return
    this.recordedNetworkFailure = false
    this.hls?.startLoad(this.video.currentTime, true)
  }

  /**
   * The scrubbable window: everything still held in the SourceBuffer.
   *
   * `start` is not zero and does not stay put - hls.js trims to backBufferLength,
   * so the floor crawls forward as the stream runs. The bar has to be drawn
   * against this moving window, not against a fixed duration.
   */
  seekableWindow(): { start: number; end: number; current: number } {
    const details = this.recorded ? this.hls?.latestLevelDetails : null
    if (details) return { start: details.fragmentStart, end: details.edge, current: this.video.currentTime }
    const s = this.video.seekable
    const b = this.video.buffered
    const start = s.length ? s.start(0) : b.length ? b.start(0) : 0
    const end = s.length ? s.end(s.length - 1) : b.length ? b.end(b.length - 1) : 0
    return { start, end, current: this.video.currentTime }
  }

  seekTo(time: number): void {
    const { start, end } = this.seekableWindow()
    // Clamp inside the window; seeking past the live edge stalls the demuxer.
    this.video.currentTime = Math.min(end, Math.max(start, time))
    this.retryRecordedLoading()
  }

  /**
   * Wall-clock ms of the frame on screen, from the segments'
   * EXT-X-PROGRAM-DATE-TIME. Null before the first dated segment, or with none.
   */
  playingDate(): number | null {
    return this.hls?.playingDate?.getTime() ?? null
  }

  seekToLive(): void {
    const seekable = this.video.seekable
    if (seekable.length) this.video.currentTime = seekable.end(seekable.length - 1)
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
    this.hls?.destroy()
    this.hls = null
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl)
      this.objectUrl = null
    }
  }
}
