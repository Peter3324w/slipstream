import { useCallback, useEffect, useState } from 'react'
import type { AuthStatus } from '@shared/types'
import { bridgeReady } from './appHelpers'

/**
 * Sign-in is optional in a way the rest of this app is not: watching, reading
 * chat, emotes and favourites all work with no account. It is only needed to
 * *send* messages, so the entry point can be put away without losing anything.
 */
const HIDE_SIGNIN_KEY = 'slipstream.hideSignIn'

/** The Twitch account: its status from main, and the sign-in sheet. */
export function useAuth() {
  const [auth, setAuth] = useState<AuthStatus | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_SIGNIN_KEY) === '1')

  useEffect(() => {
    if (!bridgeReady()) return
    void window.slipstream.auth.status().then(setAuth)
    return window.slipstream.auth.onChanged(setAuth)
  }, [])

  const signedIn = auth?.state === 'signed_in'

  const hide = useCallback((): void => {
    localStorage.setItem(HIDE_SIGNIN_KEY, '1')
    setHidden(true)
    setSheetOpen(false)
  }, [])

  return {
    auth,
    setAuth,
    signedIn,
    // Always reachable while signed in, or there would be no way to sign out.
    showSignIn: signedIn || !hidden,
    sheetOpen,
    openSheet: (): void => setSheetOpen(true),
    closeSheet: (): void => setSheetOpen(false),
    hide
  }
}
