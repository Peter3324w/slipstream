import { useEffect, useState, type RefObject } from 'react'

/** How long the mouse can rest over the picture before it disappears. */
const IDLE_AFTER_MS = 4000

/**
 * Desktop, windowed: true once the mouse has rested over the stage for four
 * seconds. Any move, click or key brings it back. Resting on the control bar,
 * an open menu or keyboard focus in the bar never counts as idle, so the
 * cursor does not vanish from under a button.
 */
export function useIdleCursor(target: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  const [idle, setIdle] = useState(false)

  useEffect(() => {
    const stage = target.current
    if (!stage || !enabled) {
      setIdle(false)
      return
    }
    let timer: ReturnType<typeof setTimeout> | undefined

    const busy = (): boolean => {
      const controls = stage.querySelector('.controls')
      return !!controls?.matches(':hover') || !!controls?.querySelector(':focus-visible, [role="menu"]')
    }
    const wake = (): void => {
      clearTimeout(timer)
      setIdle(false)
      timer = setTimeout(() => { if (!busy()) setIdle(true) }, IDLE_AFTER_MS)
    }
    const leave = (): void => {
      clearTimeout(timer)
      setIdle(false)
    }

    stage.addEventListener('pointermove', wake)
    stage.addEventListener('pointerdown', wake)
    stage.addEventListener('wheel', wake, { passive: true })
    stage.addEventListener('keydown', wake)
    stage.addEventListener('pointerleave', leave)
    return () => {
      clearTimeout(timer)
      stage.removeEventListener('pointermove', wake)
      stage.removeEventListener('pointerdown', wake)
      stage.removeEventListener('wheel', wake)
      stage.removeEventListener('keydown', wake)
      stage.removeEventListener('pointerleave', leave)
    }
  }, [target, enabled])

  return idle
}
