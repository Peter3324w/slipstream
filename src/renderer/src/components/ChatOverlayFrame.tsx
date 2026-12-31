import { useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { drag, fit, GRIPS, loadBox, loadFill, saveBox, saveFill, type Box, type Grip, type Screen } from '@/player/chatOverlayBox'
import { Close } from './Icons'

interface Props {
  /** The chat panel this frames; its position and background are set on it. */
  pane: RefObject<HTMLElement | null>
  onClose: () => void
}

const screenNow = (): Screen => ({ width: window.innerWidth, height: window.innerHeight })

/**
 * The fullscreen chat's bar (drag to move, background slider, close) and the
 * edges and corners that resize it. A drag writes straight to the panel's
 * style: going through React would redraw the whole player on every move.
 */
export function ChatOverlayFrame({ pane, onClose }: Props): React.JSX.Element {
  const [fill, setFill] = useState(() => loadFill(localStorage))
  const box = useRef<Box | null>(null)
  const held = useRef<{ grip: Grip; x: number; y: number; from: Box } | null>(null)

  const place = (next: Box): void => {
    box.current = next
    const style = pane.current?.style
    if (!style) return
    style.setProperty('left', `${next.x * 100}%`)
    style.setProperty('top', `${next.y * 100}%`)
    style.setProperty('width', `${next.w * 100}%`)
    style.setProperty('height', `${next.h * 100}%`)
  }

  useLayoutEffect(() => {
    const el = pane.current
    const settle = (): void => place(fit(box.current ?? loadBox(localStorage, screenNow()), screenNow()))
    settle()
    window.addEventListener('resize', settle)
    return () => {
      window.removeEventListener('resize', settle)
      // Back to being the side column, which sizes itself.
      for (const name of ['left', 'top', 'width', 'height', '--overlay-fill']) el?.style.removeProperty(name)
    }
    // eslint-disable-next-line react/exhaustive-deps -- place only touches refs
  }, [pane])

  useLayoutEffect(() => {
    pane.current?.style.setProperty('--overlay-fill', String(fill / 100))
  }, [pane, fill])

  const grab = (grip: Grip) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>): void => {
      if (event.button !== 0 || !box.current) return
      if (grip === 'move' && (event.target as Element).closest('button, label')) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      held.current = { grip, x: event.clientX, y: event.clientY, from: box.current }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>): void => {
      const start = held.current
      if (start) place(drag(start.from, start.grip, event.clientX - start.x, event.clientY - start.y, screenNow()))
    },
    onLostPointerCapture: (): void => {
      if (held.current && box.current) saveBox(localStorage, box.current)
      held.current = null
    }
  })

  return (
    <>
      <div className="overlay-bar" title="Drag to move" {...grab('move')}>
        <span className="overlay-name">Chat</span>
        <label className="volume overlay-fill" title={`Background ${fill}%`}>
          Background
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={fill}
            onChange={(event) => {
              const next = Number(event.target.value)
              setFill(next)
              saveFill(localStorage, next)
            }}
            // The arrows move this slider here, not the video.
            onKeyDown={(event) => { if (event.key.startsWith('Arrow')) event.stopPropagation() }}
          />
        </label>
        <button className="ctl" type="button" onClick={onClose} title="Hide chat  (C)" aria-label="Hide chat">
          <Close size={14} />
        </button>
      </div>
      {GRIPS.map((grip) => <div key={grip} className={`overlay-grip is-${grip}`} {...grab(grip)} />)}
    </>
  )
}
