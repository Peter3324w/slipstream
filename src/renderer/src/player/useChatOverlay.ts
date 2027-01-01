import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react'
import { readFlag, writeFlag } from '@/lib/appHelpers'
import { useSyncedState } from '@/lib/useSyncedState'

const ON_KEY = 'slipstream.chatOverlay'

/** An Android WebView older than 133 has no moveBefore; there the log loses its scroll position. */
function move(parent: Element, el: Element, before: Node | null): void {
  if ('moveBefore' in parent) parent.moveBefore(el, before)
  else (parent as Element).insertBefore(el, before)
}

/**
 * Chat over the fullscreen picture.
 *
 * Fullscreen draws only the stage, and chat lives outside it. Rather than run a
 * second chat, the same panel is moved into the stage and put back afterwards;
 * moveBefore keeps its scroll position and focus. (A popover does show above a
 * fullscreen element, but Chromium makes it inert: nothing in it can be clicked.)
 * `showing` is on only in fullscreen; the choice itself is saved.
 *
 * The phone never uses the browser's fullscreen: there, held sideways is
 * fullscreen, and the caller says so with `sideways` (undefined on desktop).
 */
export function useChatOverlay(
  stage: RefObject<HTMLElement | null>,
  pane: RefObject<HTMLElement | null>,
  sideways?: boolean,
  hidden = false
): { fullscreen: boolean; on: boolean; showing: boolean; toggle: () => void } {
  const [on, setOn] = useSyncedState(ON_KEY, () => readFlag(ON_KEY))
  const [nativeFullscreen, setFullscreen] = useState(false)
  const desktop = sideways === undefined

  useEffect(() => {
    if (!desktop) return
    const update = (): void => setFullscreen(!!stage.current && document.fullscreenElement === stage.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [stage, desktop])

  const fullscreen = sideways ?? nativeFullscreen
  const showing = fullscreen && on && !hidden

  useLayoutEffect(() => {
    const el = pane.current
    const host = stage.current
    const home = el?.parentElement
    if (!el || !host || !home || !showing) return
    const next = el.nextSibling
    move(host, el, null)
    return () => {
      if (el.isConnected && home.isConnected) move(home, el, next?.parentNode === home ? next : null)
    }
  }, [stage, pane, showing])

  const toggle = useCallback((): void => {
    setOn((v) => {
      writeFlag(ON_KEY, !v)
      return !v
    })
  }, [setOn])

  return { fullscreen, on, showing, toggle }
}
