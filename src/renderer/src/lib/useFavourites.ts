import { useCallback, useEffect, useState } from 'react'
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

/**
 * The saved favourites and what Twitch last said about each (live, viewers,
 * game). The list is read once from main, then the summaries are polled.
 */
export function useFavourites(): {
  favourites: string[]
  rows: ChannelSummary[]
  mutateFavourites: (fn: (login: string) => Promise<string[]>, login: string) => Promise<void>
  setSavedFavourites: (items: string[]) => void
} {
  const [favourites, setFavourites] = useState<string[]>([])
  const [summaries, setSummaries] = useState<ChannelSummary[]>([])

  const refreshSummaries = useCallback(async (logins: string[]): Promise<void> => {
    if (!bridgeReady()) return
    if (!logins.length) {
      setSummaries([])
      return
    }
    try {
      const next = await window.slipstream.favourites.summaries(logins)
      // A batch that failed comes back as "could not check". If we already knew
      // better from the last poll, keep that rather than wiping it.
      setSummaries((prev) =>
        next.map((row) =>
          row.exists === null ? (prev.find((p) => p.login === row.login) ?? row) : row
        )
      )
    } catch {
      // Leave the previous rows up. A failed poll is not worth blanking a list
      // the user is reading, and the next tick will correct it.
    }
  }, [])

  const mutateFavourites = useCallback(
    async (fn: (login: string) => Promise<string[]>, login: string): Promise<void> => {
      if (!bridgeReady()) return
      try {
        const next = await fn(login)
        setFavourites(next)
        void refreshSummaries(next)
      } catch {
        // The list on disk is unchanged, so the UI is still telling the truth.
      }
    },
    [refreshSummaries]
  )

  useEffect(() => {
    if (!bridgeReady()) return
    void window.slipstream.favourites
      .list()
      .then((list) => {
        setFavourites(list)
        void refreshSummaries(list)
      })
      .catch(() => undefined)
  }, [refreshSummaries])

  // Poll, and catch up whenever the window is looked at again - coming back to
  // the app is exactly when a stale live/offline dot would mislead.
  useEffect(() => {
    if (!favourites.length) return
    const tick = (): void => void refreshSummaries(favourites)
    const id = setInterval(tick, SUMMARY_POLL_MS)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [favourites, refreshSummaries])

  /** For callers that already saved the list in main (the channel profile). */
  const setSavedFavourites = useCallback((items: string[]): void => {
    setFavourites(items)
    void refreshSummaries(items)
  }, [refreshSummaries])

  // Rows come from the saved list, not from the lookup. Otherwise a slow or
  // failed first poll shows "nothing here yet" over a list that is on disk.
  const rows = favourites.map((login) => summaries.find((s) => s.login === login) ?? unchecked(login))

  return { favourites, rows, mutateFavourites, setSavedFavourites }
}
