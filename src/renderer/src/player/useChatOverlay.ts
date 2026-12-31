import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { readFlag, writeFlag } from '@/lib/appHelpers'
import { useSyncedState } from '@/lib/useSyncedState'

const ON_KEY = 'slipstream.chatOverlay'

/**
 * Chat over the fullscreen picture.
 *
 * Fullscreen draws only the stage, and chat lives outside it. Rather than run a
 * second chat, the same panel is moved into the stage and put back afterwards;
 * moveBefore keeps its scroll position and focus. (A popover does show above a
 * fullscreen element, but Chromium makes it inert: nothing in it can be clicked.)
 * `showing` is on only in fullscreen; the choice itself is saved.
 */
export function useChatOverlay(
  stage: RefObject<HTMLElement | null>,
  pane: RefObject<HTMLElement | null>,
  enabled: boolean
): { fullscreen: boolean; showing: boolean; toggle: () => void } {
  const [on, setOn] = useSyncedState(ON_KEY, () => readFlag(ON_KEY))
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const update = (): void => setFullscreen(!!stage.current && document.fullscreenElement === stage.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [stage, enabled])

  const showing = enabled && fullscreen && on

  useLayoutEffect(() => {
    const el = pane.current
    const host = stage.current
    const home = el?.parentElement
    if (!el || !host || !home || !showing) return
    const next = el.nextSibling
    host.moveBefore(el, null)
    return () => {
      if (el.isConnected && home.isConnected) home.moveBefore(el, next?.parentNode === home ? next : null)
    }
  }, [stage, pane, showing])

  const toggle = useCallback((): void => {
    setOn((v) => {
      writeFlag(ON_KEY, !v)
      return !v
    })
  }, [setOn])

  return { fullscreen, showing, toggle }
}
