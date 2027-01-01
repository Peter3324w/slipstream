import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { drag, fit, GRIPS, loadBox, loadFill, saveBox, saveFill, type Box, type Grip, type Screen } from '@/player/chatOverlayBox'
import { Close } from './Icons'

interface Props {
  /** The chat panel this frames; its position and background are set on it. */
  pane: RefObject<HTMLElement | null>
  /** The phone, where there is no mouse to hover with. */
  touch: boolean
  onClose: () => void
}

/** How long the bar stays after the last touch on the chat. */
const TOUCH_HIDE_MS = 3000

const screenNow = (): Screen => ({ width: window.innerWidth, height: window.innerHeight })

/**
 * The fullscreen chat's bar (drag to move, background slider, close) and the
 * edges and corners that resize it. A drag writes straight to the panel's
 * style: going through React would redraw the whole player on every move.
 */
export function ChatOverlayFrame({ pane, touch, onClose }: Props): React.JSX.Element {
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

  // Touch's version of hovering: a touch on the chat shows its bar, and a touch
  // anywhere else hides it at once. Written straight to the panel, like a drag.
  useEffect(() => {
    const el = pane.current
    if (!touch || !el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const hide = (): void => { el.removeAttribute('data-touched') }
    const show = (): void => { el.setAttribute('data-touched', '') }
    const hideSoon = (): void => {
      clearTimeout(timer)
      timer = setTimeout(hide, TOUCH_HIDE_MS)
    }
    let waking = false
    const down = (event: Event): void => {
      clearTimeout(timer)
      waking = !el.hasAttribute('data-touched')
      if (event.target instanceof Node && el.contains(event.target)) show()
      else hide()
    }
    // The touch that brings the bar back must not also press what appears under
    // it. The hidden bar lets touches through, so those land on the panel itself.
    const end = (event: TouchEvent): void => {
      if (waking && event.target === el && event.cancelable) event.preventDefault()
    }
    // Shown to begin with, so a chat just turned on can be seen to move.
    show()
    hideSoon()
    el.addEventListener('touchend', end, { passive: false })
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointerup', hideSoon, true)
    document.addEventListener('pointercancel', hideSoon, true)
    return () => {
      clearTimeout(timer)
      hide()
      el.removeEventListener('touchend', end)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointerup', hideSoon, true)
      document.removeEventListener('pointercancel', hideSoon, true)
    }
  }, [pane, touch])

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
