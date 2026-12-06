import { useEffect, useRef } from 'react'

/** What each key does; the App decides, this only listens. */
export interface ShortcutActions {
  /** True while a dialog owns the keyboard (the stop confirmation). */
  blocked: boolean
  togglePlay: () => void
  seek: (delta: number) => void
  jumpLive: () => void
  toggleMute: () => void
  toggleChat: () => void
  toggleRail: () => void
  requestStop: () => void
  toggleHud: () => void
  resetZoom: () => void
  /** Desktop only. */
  toggleTheatre?: () => void
  /** Desktop only, set while theatre mode is on: Escape leaves it. */
  leaveTheatre?: () => void
}

/**
 * The player's keyboard shortcuts: Space, arrows, L, M, C, B, T, X, F2 and 0.
 * The listener is added once and reads the latest actions from a ref, so a
 * new closure from the App each render never re-binds it.
 */
export function useShortcuts(next: ShortcutActions): void {
  const actions = useRef(next)
  useEffect(() => {
    actions.current = next
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      // Let the modal's focused buttons and Escape handle keys normally.
      if (actions.current.blocked) return
      // Ctrl/Alt/Cmd combinations belong to the tabs (Ctrl+T, Ctrl+W) and to
      // copying text (Ctrl+C), not to the player.
      if (e.ctrlKey || e.altKey || e.metaKey) return
      const target = e.target as HTMLElement | null
      // Only bail for real text entry. Bailing for every input meant that once
      // you touched the volume slider, every shortcut silently stopped working.
      const typing =
        (target instanceof HTMLInputElement && target.type !== 'range') ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable === true
      if (typing) return

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault()
          actions.current.togglePlay()
          break
        case 'arrowleft':
          e.preventDefault()
          actions.current.seek(-10)
          break
        case 'arrowright':
          e.preventDefault()
          actions.current.seek(10)
          break
        case 'escape':
          // Fullscreen takes Escape for itself.
          if (!document.fullscreenElement) actions.current.leaveTheatre?.()
          break
        case 'l':
          actions.current.jumpLive()
          break
        case 'm':
          actions.current.toggleMute()
          break
        case 'c':
          actions.current.toggleChat()
          break
        case 'b':
          actions.current.toggleRail()
          break
        case 'x':
          e.preventDefault()
          if (!e.repeat) actions.current.requestStop()
          break
        case 'f2':
          actions.current.toggleHud()
          break
        case '0':
          actions.current.resetZoom()
          break
        case 't':
          actions.current.toggleTheatre?.()
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
