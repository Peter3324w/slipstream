import { useCallback, useRef, useState, type RefObject } from 'react'
import type { EmoteProvider } from '@shared/types'
import { EMOTE_PROVIDERS } from '@shared/types'
import { bridgeReady, readFlag } from '../lib/appHelpers'
import type { ChatList } from './messageList'

const EMOTES_KEY = 'slipstream.emotes'
/** Stored as "off" only; Twitch's own emotes are the default. */
const TWITCH_EMOTES_OFF_KEY = 'slipstream.twitchEmotesOff'

/**
 * Emotes in chat: which sources are on, and fetching a channel's table.
 *
 * @param loginRef the live channel whose chat is on screen
 * @param vodLoginRef the broadcaster of the VOD being replayed
 */
export function useEmoteSettings(
  listRef: RefObject<ChatList | null>,
  loginRef: RefObject<string | null>,
  vodLoginRef: RefObject<string | null>
) {
  /**
   * Third-party emotes, per provider. All on by default, but individually
   * switchable: 7TV is ~1000 emotes behind a 290KB index while BTTV and FFZ
   * together are a couple of hundred and cost almost nothing, so on a poor
   * connection which ones you keep is a real choice.
   */
  const [providers, setProviders] = useState<EmoteProvider[]>(() => {
    const stored = localStorage.getItem(EMOTES_KEY)
    if (stored === null) return EMOTE_PROVIDERS
    // An empty string is "none", which is different from never having chosen.
    return EMOTE_PROVIDERS.filter((p) => stored.split(',').includes(p))
  })
  const providersRef = useRef<EmoteProvider[]>(providers)

  /**
   * Twitch's own emotes. Separate from the providers above because nothing is
   * fetched for them - they arrive as ranges in the message tags - but they are
   * the bulk of what a channel uses, so "turn emotes off" has to include them or
   * it does not mean anything. Off, every emote reads as its name.
   */
  const [twitchEmotes, setTwitchEmotes] = useState(() => !readFlag(TWITCH_EMOTES_OFF_KEY))
  const twitchEmotesRef = useRef(twitchEmotes)

  const loadEmotes = useCallback(async (login: string): Promise<void> => {
    const wanted = providersRef.current
    if (!wanted.length || !bridgeReady()) {
      if (listRef.current) listRef.current.emotes = null
      return
    }

    const set = await window.slipstream.fetchEmotes(login, wanted).catch(() => null)
    if (!set) return
    // Both can change while a thousand emotes are being fetched. A VOD has no
    // live login, so its broadcaster is the one to compare against - checking
    // loginRef alone threw away every table fetched for a replay.
    const current = loginRef.current ?? vodLoginRef.current
    if (current !== login || providersRef.current !== wanted) return

    if (listRef.current) listRef.current.emotes = set.emotes
    if (set.errors.length) listRef.current?.system(`Emotes: ${set.errors.join('; ')}`)
  }, [listRef, loginRef, vodLoginRef])

  /**
   * The whole emote control: pictures, or words. Every source moves together,
   * because that is the decision anyone actually has while reading chat - and it
   * is the one that matters on a metered or tethered line, where a busy channel
   * is most of the traffic.
   */
  const setAllEmotes = useCallback(
    (on: boolean): void => {
      twitchEmotesRef.current = on
      setTwitchEmotes(on)
      localStorage.setItem(TWITCH_EMOTES_OFF_KEY, on ? '0' : '1')
      if (listRef.current) listRef.current.twitch = on

      const next = on ? EMOTE_PROVIDERS : []
      providersRef.current = next
      setProviders(next)
      localStorage.setItem(EMOTES_KEY, next.join(','))

      const login = loginRef.current ?? vodLoginRef.current
      if (login) void loadEmotes(login)
      else if (listRef.current) listRef.current.emotes = null
    },
    [loadEmotes, listRef, loginRef, vodLoginRef]
  )

  return {
    emotesOn: twitchEmotes || providers.length > 0,
    /** Read once when the chat log is created. */
    twitchEmotesRef,
    loadEmotes,
    setAllEmotes
  }
}
