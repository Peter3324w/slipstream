import { useContext, useEffect, useRef, useState } from 'react'
import type { ResolvedStream } from '@shared/types'
import { DvrBar } from '../../renderer/src/components/DvrBar'
import { ChatBubble, Heart, Pause, Play, Viewers, Volume, VolumeOff } from '../../renderer/src/components/Icons'
import { recorded, Uptime, useSummary } from '../../renderer/src/components/StreamInfo'
import type { PlayerView } from '../../renderer/src/player/playerView'
import { createAutoHide, type AutoHide } from '../autoHide'
import { compactCount } from '../format'
import { useOrientation } from '../useOrientation'
import { ChevronDown, Options, Rotate, Skip } from './icons'
import { PlayerOptions } from './PlayerOptions'
import { PopupContext } from './popup'
import { PopupPlayer } from './PopupPlayer'
import { canTurn, turnPhone } from './rotation'

const HIDE_AFTER_MS = 3000

/**
 * The phone's watch screen, drawn over the shared player: tap the picture for
 * the controls and the channel, tap again or wait three seconds and they go.
 * player.css places the info panel, under the picture upright and over the
 * bottom of it on its side, so the picture itself never changes size.
 */
export function MobilePlayer(view: PlayerView): React.JSX.Element {
  const { stream, onLeave } = view
  const { popped, shrink, expand, openChannel } = useContext(PopupContext)
  if (popped) return <PopupPlayer view={view} onExpand={expand} />
  if (stream) return <Watching key={stream.video?.id ?? stream.channel.login} view={view} stream={stream} onShrink={shrink} onChannel={openChannel} />
  // Loading, offline or failed: App draws the message, this is the way out.
  return <div className="mp is-waiting">
    <button className="mp-button" data-back aria-label="Leave the stream" onClick={onLeave}><ChevronDown /></button>
  </div>
}

function Watching({ view, stream, onShrink, onChannel }: {
  view: PlayerView
  stream: ResolvedStream
  onShrink: () => void
  onChannel: (login: string) => void
}): React.JSX.Element {
  const [visible, setVisible] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const autoHide = useRef<AutoHide | null>(null)
  const landscape = useOrientation() === 'landscape'
  const turnsBack = landscape && canTurn()
  const summary = useSummary(stream.channel.login)

  useEffect(() => {
    const controls = createAutoHide({ hideAfterMs: HIDE_AFTER_MS, onChange: setVisible })
    autoHide.current = controls
    controls.show()
    return () => controls.dispose()
  }, [])

  // A paused picture with nothing on it looks frozen, and a menu is in use.
  const held = !view.playing || optionsOpen
  useEffect(() => {
    if (!held) return
    const controls = autoHide.current
    controls?.hold()
    return () => controls?.release()
  }, [held])

  const holdWhileDragging = (): void => {
    const controls = autoHide.current
    controls?.hold()
    const end = (): void => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      controls?.release()
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const onTap = (event: React.MouseEvent): void => {
    const used = (event.target as Element).closest('button, .mp-seek, .mp-info')
    if (used) autoHide.current?.show()
    else autoHide.current?.toggle()
  }

  const live = stream.kind === 'live'
  const name = stream.channel.author || stream.channel.login
  const title = stream.channel.title || summary?.title
  const game = stream.channel.category || summary?.game
  const behindLive = view.dvr.end - view.dvr.current >= 5

  return <>
    <div className={`mp${visible ? ' is-visible' : ''}`} onClick={onTap}>
      <div className="mp-controls">
        <div className="mp-row">
          {/* One step down each time: sideways to upright, upright to the pop-up. */}
          <button className="mp-button" data-back aria-label={turnsBack ? 'Back to portrait' : 'Shrink to the pop-up player'}
            onClick={turnsBack ? () => void turnPhone('portrait') : onShrink}><ChevronDown /></button>
          <span className="mp-space" />
          <button className="mp-button" aria-label="Quality and chat options" onClick={() => setOptionsOpen(true)}><Options /></button>
        </div>

        <div className="mp-centre">
          <button className="mp-button" aria-label="Back 10 seconds" onClick={() => view.onSeek(-10)}><Skip back /></button>
          <button className="mp-button mp-play" aria-label={view.playing ? 'Pause' : 'Play'} onClick={view.onPlayPause}>
            {view.playing ? <Pause size={46} /> : <Play size={46} />}
          </button>
          <button className="mp-button" aria-label="Forward 10 seconds" disabled={!behindLive} onClick={() => view.onSeek(10)}><Skip /></button>
        </div>

        <div className="mp-row mp-bottom">
          {live && <span className="mp-status">
            <i className="mp-live-dot" />{summary?.startedAt ? <Uptime since={summary.startedAt} /> : 'Live'}
          </span>}
          {live && summary?.viewers != null && <span className="mp-status" aria-label={`${summary.viewers} viewers`}>
            <Viewers size={16} />{compactCount(summary.viewers)}
          </span>}
          <span className="mp-space" />
          {landscape && <button className={`mp-button${view.chatShown ? '' : ' is-off'}`} aria-label="Show chat"
            aria-pressed={view.chatShown} onClick={view.onToggleChat}><ChatBubble size={22} /></button>}
          <button className="mp-button" aria-label={view.muted ? 'Unmute' : 'Mute'} onClick={view.onToggleMute}>
            {view.muted ? <VolumeOff size={22} /> : <Volume size={22} />}
          </button>
          {canTurn() && <button className="mp-button" aria-label={landscape ? 'Turn upright' : 'Turn sideways'}
            onClick={() => void turnPhone(landscape ? 'portrait' : 'landscape')}><Rotate landscape={landscape} /></button>}
        </div>

        <div className="mp-seek" onPointerDown={holdWhileDragging}>
          <DvrBar start={view.dvr.start} end={view.dvr.end} current={view.dvr.current} disabled={false}
            vod={!live} storyboard={stream.video?.storyboard} onSeek={view.onSeekTo} onJumpLive={view.onJumpLive} />
        </div>
      </div>

      <section className="mp-info" aria-label="Channel">
        <button className="mp-channel" disabled={!stream.channel.login} aria-label={`${name}: channel and past broadcasts`}
          onClick={() => onChannel(stream.channel.login)}>
          {summary?.avatar
            ? <img className="mp-avatar" src={summary.avatar} alt="" decoding="async" />
            : <span className="mp-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>}
          <div className="mp-info-text">
            <strong>{name}</strong>
            {title && <p>{title}</p>}
            <small>{[live ? null : recorded(stream.video?.recordedAt), game].filter(Boolean).join(' · ')}</small>
          </div>
        </button>
        <button className={`mp-favourite${view.favourite ? ' is-on' : ''}`} aria-pressed={view.favourite}
          aria-label={view.favourite ? 'Remove from favourites' : 'Add to favourites'} onClick={view.onFavourite}>
          <Heart size={20} filled={view.favourite} />
        </button>
      </section>
    </div>
    {optionsOpen && <PlayerOptions view={view} onClose={() => setOptionsOpen(false)} />}
  </>
}
