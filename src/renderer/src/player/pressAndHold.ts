/** About when Android's own long press fires. */
export const HOLD_MS = 500
/** A finger is never quite still; further than this is a drag or a scroll. */
const SLOP_PX = 10
/** Things with a press or a drag of their own. */
const BUSY = 'button, input, .mp-seek, .overlay-bar, .overlay-grip, .stage-menu'

/** Calls onHold with the place a finger has rested on. Returns the undo. */
export function pressAndHold(target: EventTarget, onHold: (x: number, y: number) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let from: { x: number; y: number } | null = null
  /** The finger coming back up must not also count as a tap on what is under it. */
  let swallow = false

  const stop = (): void => {
    clearTimeout(timer)
    from = null
  }
  const down = (e: Event): void => {
    const event = e as PointerEvent
    stop()
    swallow = false
    // A second finger is a pinch.
    if (!event.isPrimary || event.button !== 0) return
    if ((event.target as Element | null)?.closest?.(BUSY)) return
    const at = { x: event.clientX, y: event.clientY }
    from = at
    timer = setTimeout(() => {
      from = null
      swallow = true
      onHold(at.x, at.y)
    }, HOLD_MS)
  }
  const move = (e: Event): void => {
    const event = e as PointerEvent
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLOP_PX) stop()
  }
  const click = (event: Event): void => {
    if (!swallow) return
    swallow = false
    event.preventDefault()
    event.stopPropagation()
  }

  const listeners: [string, (event: Event) => void][] = [
    ['pointerdown', down], ['pointermove', move], ['pointerup', stop], ['pointercancel', stop], ['click', click]
  ]
  for (const [name, run] of listeners) target.addEventListener(name, run, true)
  return () => {
    stop()
    for (const [name, run] of listeners) target.removeEventListener(name, run, true)
  }
}
