import { useEffect, useRef, useState } from 'react'
import type { ResolvedStream } from '@shared/types'
import { Player, type QualityLevel } from '../player/hls'
import { useVodResume, vodResumeAt } from '../player/useVodResume'
import { bridgeReady, RESOLVE_TIMEOUT_MS, tabBridge, withTimeout } from '../lib/appHelpers'
import { Layers, Pause, Play, Volume, VolumeOff } from '../components/Icons'

/*
 * One stream in the multi-view grid: a live channel or a past broadcast. No
 * chat; a small player (see Player's `small`) that by
 * default picks the rendition the tile can show. Each tile is its own slot in
 * main, so streams (and a VOD's CDN access) never trip over each other.
 *
 * Any number of tiles can play sound, each at its own volume.
 */

export type TileState = 'loading' | 'live' | 'vod' | 'error'

interface Props {
  /** What to play: a channel login or "videos/<id>". */
  target: string
  slot: string
  sound: boolean
  volume: number
  /** The whole multi-view tab is muted from its speaker in the tab bar. */
  tabMuted: boolean
  avatar: (login: string) => string | null
  onSound: () => void
  onVolume: (volume: number) => void
  onClose: () => void
  onState: (state: TileState) => void
}

const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export function MultiTile({
  target, slot, sound, volume, tabMuted, avatar, onSound, onVolume, onClose, onState
}: Props): React.JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<Player | null>(null)
  const [stream, setStream] = useState<ResolvedStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [levels, setLevels] = useState<QualityLevel[]>([])
  const [activeLevel, setActiveLevel] = useState(-1)
  /** null = Auto (fits the tile). A label, so it survives a manifest refresh. */
  const [pinned, setPinned] = useState<string | null>(null)
  const pinnedRef = useRef<string | null>(null)
  const [menu, setMenu] = useState<'quality' | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState({ current: 0, duration: 0 })
  useVodResume(videoRef, stream?.video?.id)
  const onStateRef = useRef(onState)
  useEffect(() => {
    onStateRef.current = onState
  }, [onState])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const bridge = tabBridge(slot)
    let alive = true
    const fail = (message: string): void => {
      if (!alive) return
      setError(message)
      onStateRef.current('error')
    }

    const player: Player = new Player(video, {
      onLevels: (next) => {
        setLevels(next)
        const match = pinnedRef.current ? next.find((l) => l.label === pinnedRef.current) : undefined
        if (match) player.setLevel(match.index)
      },
      onLevelSwitch: setActiveLevel,
      onError: fail,
      // Signed URLs expire; fetch fresh ones. A VOD picks up where it was.
      onStale: () => { if (alive) void resolve(video.currentTime || undefined) }
    }, true)
    playerRef.current = player

    async function resolve(resumeAt?: number): Promise<void> {
      if (!bridgeReady()) { fail('The app did not load properly.'); return }
      try {
        const result = await withTimeout(bridge.resolve(target), RESOLVE_TIMEOUT_MS, 'Twitch did not answer within 60 seconds.')
        if (!alive) return
        if (!result.ok) { fail(result.message); return }
        setStream(result.stream)
        setError(null)
        const vod = result.stream.kind === 'vod'
        onStateRef.current(vod ? 'vod' : 'live')
        // Where it was left, or from the start: a broadcast still being recorded
        // would otherwise open at its newest second, like live.
        player.load(result.stream.masterPlaylist, vod ? (resumeAt ?? vodResumeAt(result.stream.video?.id) ?? 0) : undefined)
      } catch (err) {
        fail(err instanceof Error ? err.message : String(err))
      }
    }

    const onPlay = (): void => setPlaying(true)
    const onPause = (): void => setPlaying(false)
    const onTime = (): void => setTime({ current: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : 0 })
    video.addEventListener('play', onPlay)
    video.addEventListener('pause', onPause)
    video.addEventListener('timeupdate', onTime)
    video.addEventListener('durationchange', onTime)

    onStateRef.current('loading')
    void resolve()

    return () => {
      alive = false
      video.removeEventListener('play', onPlay)
      video.removeEventListener('pause', onPause)
      video.removeEventListener('timeupdate', onTime)
      video.removeEventListener('durationchange', onTime)
      player.stop()
      playerRef.current = null
      if (bridgeReady()) void bridge.release().catch(() => undefined)
    }
  }, [target, slot])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.volume = volume
    video.muted = !sound || tabMuted || volume === 0
  }, [sound, tabMuted, volume])

  const pick = (label: string | null): void => {
    pinnedRef.current = label
    setPinned(label)
    setMenu(null)
    const match = label ? levels.find((l) => l.label === label) : undefined
    playerRef.current?.setLevel(match ? match.index : -1)
  }

  const togglePlay = (): void => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => undefined)
    else video.pause()
  }

  const vod = stream?.kind === 'vod'
  const login = stream?.channel.login || (target.startsWith('videos/') ? '' : target)
  const name = stream?.channel.author ?? (target.startsWith('videos/') ? 'Past broadcast' : target)
  const title = stream?.channel.title ?? ''
  const picture = login ? avatar(login) : null
  const activeLabel = levels.find((l) => l.index === activeLevel)?.label
  const audible = sound && volume > 0
  const stop = (e: React.SyntheticEvent): void => e.stopPropagation()

  return (
    <div className={`multi-tile ${audible ? 'has-audio' : ''} ${menu ? 'has-menu' : ''} ${playing ? '' : 'is-paused'}`}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('.multi-tile-bar')) return
        const tile = e.currentTarget
        if (document.fullscreenElement) void document.exitFullscreen()
        else void tile.requestFullscreen().catch(() => undefined)
      }}
      onClick={() => setMenu(null)}>
      <video ref={videoRef} playsInline />
      {!stream && !error && <div className="multi-tile-note"><span className="multi-spinner" />Opening {name}...</div>}
      {error && (
        <div className="multi-tile-note is-error">
          <b>{name}</b>
          <span>{error}</span>
        </div>
      )}
      {stream && <span className={`multi-badge ${vod ? 'is-vod' : ''}`}>{vod ? 'VOD' : 'LIVE'}</span>}

      <div className="multi-tile-bar" onClick={stop} onDoubleClick={stop}>
        {vod && time.duration > 0 && (
          <div className="multi-seek">
            <span>{clock(time.current)}</span>
            <input type="range" min={0} max={time.duration} step={1} value={time.current}
              aria-label="Seek" style={{ '--fill': `${(time.current / time.duration) * 100}%` } as React.CSSProperties}
              onChange={(e) => playerRef.current?.seekTo(Number(e.target.value))} />
            <span>{clock(time.duration)}</span>
          </div>
        )}
        <div className="multi-tile-row">
          <button className="multi-tile-btn" onClick={togglePlay} disabled={!stream}
            title={playing ? 'Pause' : 'Play'} aria-label={playing ? `Pause ${name}` : `Play ${name}`}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <span className="multi-tile-who">
            {picture ? <img src={picture} alt="" decoding="async" /> : <span className="multi-tile-initial">{name.charAt(0).toUpperCase()}</span>}
            <span className="multi-tile-text">
              <span className="multi-tile-name">{name}</span>
              {title && <span className="multi-tile-title" title={title}>{title}</span>}
            </span>
          </span>

          {/* Sound: the button turns it on or off; the slider above it sets how loud. */}
          <div className="multi-volume">
            <div className="multi-volume-pop">
              <span>{Math.round(volume * 100)}</span>
              <span className="multi-volume-track">
                <input type="range" min={0} max={1} step={0.01} value={volume}
                  aria-label={`${name} volume`} aria-orientation="vertical" style={{ '--fill': `${volume * 100}%` } as React.CSSProperties}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    onVolume(v)
                    if (v > 0 && !sound) onSound()
                  }} />
              </span>
            </div>
            <button className={`multi-tile-btn ${audible ? 'is-on' : ''}`} onClick={onSound}
              title={audible ? 'Mute this stream' : 'Play this stream\'s sound'}
              aria-label={audible ? `Mute ${name}` : `Unmute ${name}`} aria-pressed={audible}>
              {audible ? <Volume size={16} /> : <VolumeOff size={16} />}
            </button>
          </div>

          <div className="multi-quality">
            {menu === 'quality' && (
              <div className="multi-menu" role="menu">
                <button role="menuitemradio" aria-checked={pinned === null} className={pinned === null ? 'is-on' : ''} onClick={() => pick(null)}>
                  Auto{pinned === null && activeLabel ? ` (${activeLabel})` : ''}
                </button>
                {[...levels].sort((a, b) => b.bitrate - a.bitrate).map((l) => (
                  <button key={l.index} role="menuitemradio" aria-checked={pinned === l.label}
                    className={pinned === l.label ? 'is-on' : ''} onClick={() => pick(l.label)}>
                    {l.label}
                  </button>
                ))}
              </div>
            )}
            <button className={`multi-tile-btn multi-quality-btn ${menu === 'quality' ? 'is-open' : ''}`} disabled={!levels.length}
              onClick={() => setMenu((m) => (m === 'quality' ? null : 'quality'))}
              title="Quality" aria-label={`Quality: ${pinned ?? 'Auto'}`} aria-haspopup="menu" aria-expanded={menu === 'quality'}>
              <Layers size={14} />
              <span>{pinned ?? activeLabel ?? 'Auto'}</span>
            </button>
          </div>

          <button className="multi-tile-btn" title="Remove from multi-view" aria-label={`Remove ${name}`} onClick={onClose}>
            &times;
          </button>
        </div>
      </div>
    </div>
  )
}
