import { useRef } from 'react'
import { Close, Pause, Play } from '../../renderer/src/components/Icons'
import type { PlayerView } from '../../renderer/src/player/playerView'

/** Less than this is a tap, not a drag. */
const DRAG_FROM_PX = 8

/**
 * The floating window's face: tap to go back to the full player, drag to any
 * corner. The window is .mobile-player itself, so the video never remounts;
 * the drag moves that element directly and leaves the corner on it for CSS.
 */
export function PopupPlayer({ view, onExpand }: { view: PlayerView; onExpand: () => void }): React.JSX.Element {
  const drag = useRef<{ id: number; x: number; y: number; moving: boolean } | null>(null)
  const frame = (event: React.PointerEvent): HTMLElement | null => event.currentTarget.closest('.mobile-player')

  const onMove = (event: React.PointerEvent): void => {
    const from = drag.current
    if (!from || from.id !== event.pointerId) return
    const x = event.clientX - from.x
    const y = event.clientY - from.y
    if (!from.moving) {
      if (Math.hypot(x, y) < DRAG_FROM_PX) return
      from.moving = true
      // Captured only now: from the start, it would swallow the buttons' taps.
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const el = frame(event)
    if (el) el.style.transform = `translate(${x}px, ${y}px)`
  }

  const onEnd = (event: React.PointerEvent): void => {
    const moved = drag.current?.moving
    drag.current = null
    const el = frame(event)
    if (!moved || !el) return
    const from = el.getBoundingClientRect()
    const side = from.x + from.width / 2 < window.innerWidth / 2 ? 'left' : 'right'
    const edge = from.y + from.height / 2 < window.innerHeight / 2 ? 'top' : 'bottom'
    el.style.transform = ''
    el.dataset.corner = `${edge}-${side}`
    const to = el.getBoundingClientRect()
    el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }],
      { duration: 200, easing: 'ease-out' })
  }

  return <div className="mp-popup"
    onPointerDown={(event) => { drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false } }}
    onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
    <button className="mp-popup-open" aria-label="Open the full player" onClick={onExpand}>
      {!view.stream && <span>Tap to open</span>}
    </button>
    {view.stream && <button className="mp-button mp-popup-play" aria-label={view.playing ? 'Pause' : 'Play'} onClick={view.onPlayPause}>
      {view.playing ? <Pause size={20} /> : <Play size={20} />}
    </button>}
    <button className="mp-button mp-popup-close" aria-label="Stop watching" onClick={view.onLeave}><Close size={20} /></button>
  </div>
}
