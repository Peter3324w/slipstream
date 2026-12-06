import { useEffect, useRef, useState } from 'react'
import type { ResolvedStream } from '@shared/types'
import { Player } from '../player/hls'
import { bridgeReady, RESOLVE_TIMEOUT_MS, tabBridge, withTimeout } from '../lib/appHelpers'
import { Volume, VolumeOff } from '../components/Icons'

/*
 * One stream in the multi-view grid. Live only, no chat, no rewind: a small
 * player (see Player's `small`) that picks the rendition the tile can show.
 * Each tile is its own slot in main, so streams never trip over each other.
 */

interface Props {
  login: string
  slot: string
  /** The one tile whose sound is on. */
  audio: boolean
  /** The whole multi-view tab is muted from its speaker in the tab bar. */
  tabMuted: boolean
  volume: number
  avatar: string | null
  onAudio: () => void
  onClose: () => void
  onState: (state: TileState) => void
}

export type TileState = 'loading' | 'live' | 'error'

export function MultiTile({ login, slot, audio, tabMuted, volume, avatar, onAudio, onClose, onState }: Props): React.JSX.Element {
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<Player | null>(null)
  const [stream, setStream] = useState<ResolvedStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const onStateRef = useRef(onState)
  useEffect(() => {
    onStateRef.current = onState
  }, [onState])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const bridge = tabBridge(slot)
    let alive = true

    const resolve = async (): Promise<void> => {
      if (!bridgeReady()) { setError('The app did not load properly.'); return }
      try {
        const result = await withTimeout(bridge.resolve(login), RESOLVE_TIMEOUT_MS, 'Twitch did not answer within 60 seconds.')
        if (!alive) return
        if (!result.ok) { setError(result.message); onStateRef.current('error'); return }
        setStream(result.stream)
        setError(null)
        onStateRef.current('live')
        player.load(result.stream.masterPlaylist)
      } catch (err) {
        if (!alive) return
        setError(err instanceof Error ? err.message : String(err))
        onStateRef.current('error')
      }
    }

    const player: Player = new Player(video, {
      onLevels: () => undefined,
      onLevelSwitch: () => undefined,
      onError: (message) => { if (alive) { setError(message); onStateRef.current('error') } },
      // Signed URLs expire; fetch fresh ones. A tile has no rewind to keep.
      onStale: () => { if (alive) void resolve() }
    }, true)
    playerRef.current = player
    onStateRef.current('loading')
    void resolve()

    return () => {
      alive = false
      player.stop()
      playerRef.current = null
      if (bridgeReady()) void bridge.release().catch(() => undefined)
    }
  }, [login, slot])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.volume = volume
    video.muted = !audio || tabMuted
  }, [audio, tabMuted, volume])

  const name = stream?.channel.author ?? login
  const title = stream?.channel.title ?? ''
  return (
    <div className={`multi-tile ${audio ? 'has-audio' : ''}`} onClick={onAudio}
      onDoubleClick={(e) => {
        const tile = e.currentTarget
        if (document.fullscreenElement) void document.exitFullscreen()
        else void tile.requestFullscreen().catch(() => undefined)
      }}>
      <video ref={videoRef} playsInline />
      {!stream && !error && <div className="multi-tile-note"><span className="multi-spinner" />Opening {login}...</div>}
      {error && (
        <div className="multi-tile-note is-error">
          <b>{login}</b>
          <span>{error}</span>
        </div>
      )}
      <div className="multi-tile-bar">
        <span className="multi-tile-who">
          {avatar ? <img src={avatar} alt="" decoding="async" /> : <span className="multi-tile-initial">{name.charAt(0).toUpperCase()}</span>}
          <span className="multi-tile-text">
            <span className="multi-tile-name">{name}</span>
            {title && <span className="multi-tile-title" title={title}>{title}</span>}
          </span>
        </span>
        <button className={`multi-tile-btn ${audio ? 'is-on' : ''}`}
          title={audio ? 'Sound is on this stream' : 'Play this stream\'s sound'}
          aria-label={audio ? `Sound on ${name}` : `Play ${name}'s sound`} aria-pressed={audio}
          onClick={(e) => { e.stopPropagation(); onAudio() }}>
          {audio ? <Volume size={16} /> : <VolumeOff size={16} />}
        </button>
        <button className="multi-tile-btn" title="Remove from multi-view" aria-label={`Remove ${name}`}
          onClick={(e) => { e.stopPropagation(); onClose() }}>
          &times;
        </button>
      </div>
    </div>
  )
}
