import { Close, Pause, Play } from './Icons'

interface Props {
  name: string
  playing: boolean
  onPlayPause: () => void
  onExpand: () => void
  onClose: () => void
}

/**
 * What lies over the picture while it plays in the corner of a channel's page
 * (desktop). The video itself is the player's own, only made small by CSS, so
 * nothing reloads on the way in or out.
 */
export function MiniPlayer({ name, playing, onPlayPause, onExpand, onClose }: Props): React.JSX.Element {
  return (
    <div className="mini">
      <button className="mini-open" onClick={onExpand} title="Back to the stream" aria-label={`Back to ${name}`} />
      <button className="mini-btn mini-close" onClick={onClose} title="Stop watching" aria-label="Stop watching"><Close size={16} /></button>
      <button className="mini-btn mini-play" onClick={onPlayPause} title={playing ? 'Pause' : 'Play'} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={20} /> : <Play size={20} />}
      </button>
      <span className="mini-name">{name}</span>
    </div>
  )
}
