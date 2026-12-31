/**
 * The window's panel layout, saved between runs and shared by every tab
 * (single players and multi-view alike) through useSyncedState.
 */
export const RAIL_KEY = 'slipstream.rail'
/** Collapsed is not hidden: the panel stays on screen as a slim strip. */
export const RAIL_COLLAPSED_KEY = 'slipstream.railCollapsed'
export const CHAT_COLLAPSED_KEY = 'slipstream.chatCollapsed'
/** Kept in sessionStorage: new tabs match, but the app never opens in theatre, where the favourites are hidden. */
export const THEATRE_KEY = 'slipstream.theatre'
