import { useCallback, useState } from 'react'
import { readFlag, writeFlag } from './appHelpers'
import { CHAT_COLLAPSED_KEY, RAIL_COLLAPSED_KEY, RAIL_KEY, THEATRE_KEY } from './layout'
import { useSyncedState } from './useSyncedState'

/**
 * Which panels sit around the player: the favourites column, chat and theatre
 * mode. These are the window's, not the tab's, so every tab shows the same
 * layout. The one exception is chat's show/hide, which is per tab and not saved.
 */
export function useLayout(desktop: boolean) {
  const [theatre, setTheatre] = useSyncedState(THEATRE_KEY, () => sessionStorage.getItem(THEATRE_KEY) === '1')
  const [railVisible, setRailVisible] = useSyncedState(RAIL_KEY, () => localStorage.getItem(RAIL_KEY) !== '0')
  const [railCollapsed, setRailCollapsed] = useSyncedState(RAIL_COLLAPSED_KEY, () => readFlag(RAIL_COLLAPSED_KEY))
  const [chatCollapsed, setChatCollapsed] = useSyncedState(CHAT_COLLAPSED_KEY, () => readFlag(CHAT_COLLAPSED_KEY))
  const [chatVisible, setChatVisible] = useState(true)

  const toggleTheatre = useCallback((): void => {
    setTheatre((v) => {
      sessionStorage.setItem(THEATRE_KEY, v ? '0' : '1')
      return !v
    })
  }, [setTheatre])

  const toggleRailCollapsed = useCallback((): void => {
    setRailCollapsed((v) => {
      writeFlag(RAIL_COLLAPSED_KEY, !v)
      return !v
    })
  }, [setRailCollapsed])

  const toggleChatCollapsed = useCallback((): void => {
    setChatCollapsed((v) => {
      writeFlag(CHAT_COLLAPSED_KEY, !v)
      return !v
    })
  }, [setChatCollapsed])

  /**
   * Show/hide only, in every state. Reconnecting is deliberately NOT on this
   * button: it costs data, so it lives behind Connect in the panel itself.
   */
  const toggleChat = useCallback((): void => setChatVisible((v) => !v), [])
  /** Opening chat again (after closing its connection) also shows it. */
  const showChat = useCallback((): void => setChatVisible(true), [])

  const toggleRailVisible = (): void => setRailVisible((visible) => {
    localStorage.setItem(RAIL_KEY, visible ? '0' : '1')
    return !visible
  })

  /** Theatre mode folds the favourites column away (desktop only). */
  const inTheatre = desktop && theatre
  const railShown = railVisible && !inTheatre
  const chatFolded = chatCollapsed || !chatVisible

  return {
    theatre,
    inTheatre,
    railVisible,
    railShown,
    railCollapsed,
    /** Collapsed or hidden: either way the chat column is not showing. */
    chatFolded,
    toggleTheatre,
    toggleRailCollapsed,
    toggleChat,
    showChat,
    /** B and the toolbar button. In theatre the column is folded away, so asking for it leaves theatre. */
    toggleRail: (): void => {
      if (inTheatre) {
        toggleTheatre()
        if (!railVisible) toggleRailVisible()
      } else toggleRailVisible()
    },
    /** The ChatMenu's rail item, which only shows or hides the column. */
    toggleRailVisible,
    /** The toolbar's chat button: one press always flips what you see. */
    toggleChatPanel: (): void => {
      if (!chatVisible) toggleChat()
      if (chatVisible || chatCollapsed) toggleChatCollapsed()
    }
  }
}
