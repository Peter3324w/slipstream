import { createContext } from 'react'

/** Whether the player is the small floating window, and how to change that. */
export interface Popup {
  popped: boolean
  shrink: () => void
  expand: () => void
  /** Open a channel's page, with the stream carrying on in the pop-up. */
  openChannel: (login: string) => void
}

export const PopupContext = createContext<Popup>({ popped: false, shrink: () => {}, expand: () => {}, openChannel: () => {} })
