import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { ChannelSummary } from '@shared/types'
import { bridgeReady } from './appHelpers'

/** Twitch changes slowly; a minute is responsive without hammering GQL. */
const SUMMARY_POLL_MS = 60_000

/** A saved favourite Twitch has not been asked about yet, or could not answer for. */
function unchecked(login: string): ChannelSummary {
  return {
    login,
    display: login,
    avatar: null,
    live: false,
    viewers: null,
    game: null,
    title: null,
    exists: null
  }
}

/*
 * One store for the whole window: every tab shows the same favourites, and
 * Twitch is polled once a minute however many tabs are open.
 */
let state: { favourites: string[]; summaries: ChannelSummary[] } = { favourites: [], summaries: [] }
const listeners = new Set<() => void>()
let started = false

function set(next: Partial<typeof state>): void {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

async function refreshSummaries(logins: string[]): Promise<void> {
  if (!bridgeReady()) return
  if (!logins.length) {
    set({ summaries: [] })
    return
  }
  try {
    const next = await window.slipstream.favourites.summaries(logins)
    // A batch that failed comes back as "could not check". If we already knew
    // better from the last poll, keep that rather than wiping it.
    const prev = state.summaries
    set({
      summaries: next.map((row) =>
        row.exists === null ? (prev.find((p) => p.login === row.login) ?? row) : row
      )
    })
  } catch {
    // Leave the previous rows up. A failed poll is not worth blanking a list
    // the user is reading, and the next tick will correct it.
  }
}

/** Read the saved list once, then poll - and catch up whenever the window is
    looked at again, which is exactly when a stale live/offline dot would mislead. */
function startOnce(): void {
  if (started || !bridgeReady()) return
  started = true
  void window.slipstream.favourites
    .list()
    .then((list) => {
      set({ favourites: list })
      void refreshSummaries(list)
    })
    .catch(() => undefined)
  const tick = (): void => {
    if (state.favourites.length) void refreshSummaries(state.favourites)
  }
  setInterval(tick, SUMMARY_POLL_MS)
  window.addEventListener('focus', tick)
}

async function mutateFavourites(fn: (login: string) => Promise<string[]>, login: string): Promise<void> {
  if (!bridgeReady()) return
  try {
    const next = await fn(login)
    set({ favourites: next })
    void refreshSummaries(next)
  } catch {
    // The list on disk is unchanged, so the UI is still telling the truth.
  }
}

/** For callers that already saved the list in main (the channel profile). */
function setSavedFavourites(items: string[]): void {
  set({ favourites: items })
  void refreshSummaries(items)
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
const snapshot = (): typeof state => state

/**
 * The saved favourites and what Twitch last said about each (live, viewers,
 * game).
 */
export function useFavourites(): {
  favourites: string[]
  rows: ChannelSummary[]
  mutateFavourites: (fn: (login: string) => Promise<string[]>, login: string) => Promise<void>
  setSavedFavourites: (items: string[]) => void
} {
  const { favourites, summaries } = useSyncExternalStore(subscribe, snapshot)
  useEffect(startOnce, [])

  // Rows come from the saved list, not from the lookup. Otherwise a slow or
  // failed first poll shows "nothing here yet" over a list that is on disk.
  const rows = useMemo(
    () => favourites.map((login) => summaries.find((s) => s.login === login) ?? unchecked(login)),
    [favourites, summaries]
  )
  return { favourites, rows, mutateFavourites, setSavedFavourites }
}
