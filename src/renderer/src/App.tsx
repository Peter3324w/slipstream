import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type {
  AuthStatus,
  EmoteProvider,
  ResolveFailure,
  ResolveResult,
  ResolvedStream
} from '@shared/types'
import { EMOTE_PROVIDERS } from '@shared/types'
import { parseWatchInput, type WatchTarget } from '@shared/channel'
import { Player, type QualityLevel } from './player/hls'
import { PauseRecording, type RecordingState } from './player/pauseRecording'
import { useVideoZoom } from './player/zoom'
import { useFullscreenControls } from './player/useFullscreenControls'
import { useIdleCursor } from './player/useIdleCursor'
import { TwitchChat, type ChatState } from './chat/irc'
import { ChatList } from './chat/messageList'
import { ChatSync } from './chat/sync'
import { VodChat, type VodChatState } from './chat/vodChat'
import { EmoteTraffic } from './chat/emotes'
import { ChatPane } from './components/ChatPane'
import { StageVods } from './components/StageVods'
import { Controls } from './components/Controls'
import { StopConfirmation } from './components/StopConfirmation'
import { MemoryHud } from './components/MemoryHud'
import { ChatMenu } from './components/ChatMenu'
import { Favourites } from './components/Favourites'
import { SignIn } from './components/SignIn'
import { Placeholder } from './components/Placeholder'
import { ChannelProfile } from './components/ChannelProfile'
import { WindowControls } from './components/WindowControls'
import { bridgeReady, readFlag, RESOLVE_TIMEOUT_MS, tabBridge, vodAge, withTimeout, writeFlag } from './lib/appHelpers'
import { useSyncedState } from './lib/useSyncedState'
import { CHAT_COLLAPSED_KEY, RAIL_COLLAPSED_KEY, RAIL_KEY, THEATRE_KEY } from './lib/layout'
import { SearchForm } from './components/SearchForm'
import { ChatBubble, Heart, Rail } from './components/Icons'
import { HELP_ME_URL, HELP_URL, openLink } from './onboarding/links'
import { startTour } from './onboarding/Onboarding'
import { StreamInfo } from './components/StreamInfo'
import { MoreAppsButton } from './components/MoreApps'
import { useFavourites } from './lib/useFavourites'
import { useFollowing } from './lib/useFollowing'
import { useShortcuts } from './lib/useShortcuts'

type Phase =
  | { kind: 'idle' }
  | { kind: 'resolving'; channel: string }
  | { kind: 'playing'; stream: ResolvedStream }
  | { kind: 'error'; reason: ResolveFailure; message: string }

const VOLUME_KEY = 'slipstream.volume'
const QUALITY_KEY = 'slipstream.quality'
const CHAT_CLOSED_KEY = 'slipstream.chatClosed'
/**
 * Sign-in is optional in a way the rest of this app is not: watching, reading
 * chat, emotes and favourites all work with no account. It is only needed to
 * *send* messages, so the entry point can be put away without losing anything.
 */
const HIDE_SIGNIN_KEY = 'slipstream.hideSignIn'
const EMOTES_KEY = 'slipstream.emotes'
/** Stored as "off" only; Twitch's own emotes are the default. */
const TWITCH_EMOTES_OFF_KEY = 'slipstream.twitchEmotesOff'
/** Stored as "off" only; sync is the default. */
const CHAT_SYNC_OFF_KEY = 'slipstream.chatSyncOff'

/** Said once, in the log, so replay is never mistaken for a live room. */
const VOD_CHAT_NOTE = 'Replaying chat as it was said. Pause or seek and it follows the video.'

/** What a tab shows in the tab bar. */
export interface TabInfo {
  label: string
  state: 'idle' | 'loading' | 'live' | 'vod' | 'error'
  /** The channel's picture when it is a favourite (the rail already has it). */
  avatar: string | null
  /** A multi-view tab, drawn with a grid icon. */
  multi?: boolean
}

interface AppProps {
  initialWatch?: string
  onHome?: () => void
  /** Which tab this is, so main keeps each tab's stream apart. */
  slot?: string
  /** False while another tab is in front: shortcuts and title are left to it. */
  active?: boolean
  /** Muted from the tab bar's speaker button; a background tab otherwise keeps its sound. */
  tabMuted?: boolean
  /** The tab bar, drawn above the player and chat. */
  tabBar?: ReactNode
  onInfo?: (info: TabInfo) => void
  /** Ctrl+click or middle-click on a favourite. */
  onOpenInNewTab?: (login: string) => void
}

export default function App({
  initialWatch, onHome, slot = 'main', active = true, tabMuted = false, tabBar, onInfo, onOpenInNewTab
}: AppProps = {}): React.JSX.Element {
  /** The tabbed desktop window, as opposed to the phone app's single player. */
  const desktop = tabBar !== undefined
  // Refs, so the callbacks below stay stable; the slot never changes for a tab.
  const bridgeRef = useRef(tabBridge(slot))
  const onInfoRef = useRef(onInfo)
  useEffect(() => {
    onInfoRef.current = onInfo
  }, [onInfo])
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const fullscreenControlsHidden = useFullscreenControls(stageRef)
  const zoom = useVideoZoom(wrapRef, videoRef)
  const resetZoom = zoom.reset
  const logRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
  const recordingRef = useRef<PauseRecording | null>(null)
  const liveArmedRef = useRef(false)
  const liveMasterRef = useRef<string | null>(null)
  const [recording, setRecording] = useState<RecordingState>({ kind: 'idle', error: null })
  const chatRef = useRef<TwitchChat | null>(null)
  const listRef = useRef<ChatList | null>(null)
  const syncRef = useRef<ChatSync | null>(null)
  /** The channel currently on screen, readable from callbacks without re-binding. */
  const loginRef = useRef<string | null>(null)

  const [input, setInput] = useState('')
  const [profileLogin, setProfileLogin] = useState<string | null>(null)
  /** Mirrors loginRef for rendering; a ref alone would not trigger an update. */
  const [channel, setChannel] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [stopRequested, setStopRequested] = useState(false)
  const [levels, setLevels] = useState<QualityLevel[]>([])
  /** What hls.js is actually playing. Under ABR this moves on its own. */
  const [activeLevel, setActiveLevel] = useState(-1)
  /**
   * What the viewer asked for, as a label rather than an index, because level
   * indices are per-manifest and mean nothing on the next channel. null = Auto.
   */
  const [pinnedLabel, setPinnedLabel] = useState<string | null>(() =>
    localStorage.getItem(QUALITY_KEY)
  )
  const pinnedRef = useRef<string | null>(pinnedLabel)
  const [playing, setPlaying] = useState(false)
  // Desktop: the mouse fades off a playing picture after 4 s of rest.
  const cursorIdle = useIdleCursor(stageRef, desktop && playing)
  /** The scrubbable window. Polled, because MSE has no event for it moving. */
  const [dvr, setDvr] = useState({ start: 0, end: 0, current: 0 })
  const [volume, setVolume] = useState(() => Number(localStorage.getItem(VOLUME_KEY) ?? 0.6))
  const [muted, setMuted] = useState(false)
  const [chatState, setChatState] = useState<ChatState>('idle')
  const [showJump, setShowJump] = useState(false)
  const { favourites, rows, mutateFavourites, setSavedFavourites: updateProfileFavourites } = useFavourites()
  const following = useFollowing()
  // Panel layout is the window's, not the tab's: the same in every tab.
  const [theatre, setTheatre] = useSyncedState(THEATRE_KEY, () => readFlag(THEATRE_KEY))
  const [railVisible, setRailVisible] = useSyncedState(RAIL_KEY, () => localStorage.getItem(RAIL_KEY) !== '0')
  const [railCollapsed, setRailCollapsed] = useSyncedState(RAIL_COLLAPSED_KEY, () => readFlag(RAIL_COLLAPSED_KEY))
  const [chatCollapsed, setChatCollapsed] = useSyncedState(CHAT_COLLAPSED_KEY, () => readFlag(CHAT_COLLAPSED_KEY))
  /** Chat held back to the frame on screen, so pausing or rewinding moves it too. */
  const [chatSync, setChatSync] = useState(() => !readFlag(CHAT_SYNC_OFF_KEY))

  const [auth, setAuth] = useState<AuthStatus | null>(null)
  const [showSignInSheet, setShowSignInSheet] = useState(false)
  const [hideSignIn, setHideSignIn] = useState(() => localStorage.getItem(HIDE_SIGNIN_KEY) === '1')
  /** Set from USERSTATE: Twitch accepting the token is what makes sending real. */
  const [canSend, setCanSend] = useState(false)

  const [chatVisible, setChatVisible] = useState(true)
  /**
   * Closed is not hidden. Hidden keeps the socket up, so the log stays current
   * and you pay for it the whole time. Closed drops the connection and frees the
   * message nodes; coming back costs a reconnect and starts from nothing.
   * Persisted, because closing it is a deliberate choice about data.
   */
  const [chatClosed, setChatClosed] = useState(() => localStorage.getItem(CHAT_CLOSED_KEY) === '1')
  const chatClosedRef = useRef(chatClosed)
  const [chatBytes, setChatBytes] = useState(0)

  /**
   * Third-party emotes, per provider. All on by default, but individually
   * switchable: 7TV is ~1000 emotes behind a 290KB index while BTTV and FFZ
   * together are a couple of hundred and cost almost nothing, so on a poor
   * connection which ones you keep is a real choice.
   */
  const [emoteProviders, setEmoteProviders] = useState<EmoteProvider[]>(() => {
    const stored = localStorage.getItem(EMOTES_KEY)
    if (stored === null) return EMOTE_PROVIDERS
    // An empty string is "none", which is different from never having chosen.
    return EMOTE_PROVIDERS.filter((p) => stored.split(',').includes(p))
  })
  const emoteProvidersRef = useRef<EmoteProvider[]>(emoteProviders)

  /**
   * Twitch's own emotes. Separate from the providers above because nothing is
   * fetched for them - they arrive as ranges in the message tags - but they are
   * the bulk of what a channel uses, so "turn emotes off" has to include them or
   * it does not mean anything. Off, every emote reads as its name.
   */
  const [twitchEmotes, setTwitchEmotes] = useState(() => !readFlag(TWITCH_EMOTES_OFF_KEY))
  const twitchEmotesRef = useRef(twitchEmotes)

  /**
   * What is being watched, and the token that makes a slow resolve discard itself.
   * Separate from loginRef, which means something narrower: the channel whose chat
   * and emotes are live. A VOD has neither, so that one stays null.
   */
  const targetRef = useRef<WatchTarget | null>(null)
  const vodRef = useRef(false)
  /** The VOD being replayed, and whose channel's emotes it draws with. */
  const vodIdRef = useRef<string | null>(null)
  const vodLoginRef = useRef<string | null>(null)
  const vodChatRef = useRef<VodChat | null>(null)
  const [vodChatState, setVodChatState] = useState<VodChatState>('idle')
  const [emoteBytes, setEmoteBytes] = useState(0)
  const trafficRef = useRef<EmoteTraffic | null>(null)
  const [hudVisible, setHudVisible] = useState(false)

  /**
   * Handed to the chat client, which calls it on every connect and reconnect.
   * Deliberately a function rather than a value: the token is fetched from main
   * at the moment it is needed and never parked in renderer state.
   */
  const credentials = useCallback(async () => {
    if (!bridgeReady()) return null
    return window.slipstream.auth.chatCredentials()
  }, [])

  const loadEmotes = useCallback(async (login: string): Promise<void> => {
    const wanted = emoteProvidersRef.current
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
    if (current !== login || emoteProvidersRef.current !== wanted) return

    if (listRef.current) listRef.current.emotes = set.emotes
    if (set.errors.length) listRef.current?.system(`Emotes: ${set.errors.join('; ')}`)
  }, [])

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
      emoteProvidersRef.current = next
      setEmoteProviders(next)
      localStorage.setItem(EMOTES_KEY, next.join(','))

      const login = loginRef.current ?? vodLoginRef.current
      if (login) void loadEmotes(login)
      else if (listRef.current) listRef.current.emotes = null
    },
    [loadEmotes]
  )

  const start = useCallback(async (raw: string): Promise<void> => {
    setProfileLogin(null)
    const target = parseWatchInput(raw)
    if (!target) {
      setPhase({
        kind: 'error',
        reason: 'invalid_channel',
        message: 'That does not look like a channel name or a VOD link.'
      })
      return
    }
    const isVod = target.kind === 'vod'
    const login = isVod ? null : target.login

    if (!bridgeReady()) {
      setPhase({
        kind: 'error',
        reason: 'error',
        message:
          'The preload bridge did not load, so nothing can reach Twitch. That is a build problem, not a network one.'
      })
      return
    }

    setStopRequested(false)
    liveArmedRef.current = false
    liveMasterRef.current = null
    void recordingRef.current?.cancel()
    targetRef.current = target
    vodRef.current = isVod
    loginRef.current = login
    vodIdRef.current = null
    vodLoginRef.current = null
    setChannel(login)
    setPhase({ kind: 'resolving', channel: isVod ? `that VOD` : target.login })
    setLevels([])

    // Let go of what was playing before asking for the next thing. Otherwise it
    // carries on under the spinner, and if the resolve fails - an offline
    // favourite - it keeps downloading and sounding behind the error screen.
    playerRef.current?.stop()
    vodChatRef.current?.stop()
    setActiveLevel(-1)
    setPlaying(false)
    setDvr({ start: 0, end: 0, current: 0 })

    let result: ResolveResult
    try {
      result = await withTimeout(
        bridgeRef.current.resolve(raw),
        RESOLVE_TIMEOUT_MS,
        'Twitch did not answer within 60 seconds.'
      )
    } catch (err) {
      if (targetRef.current !== target) return
      setPhase({
        kind: 'error',
        reason: 'error',
        message: err instanceof Error ? err.message : String(err)
      })
      return
    }

    // The user may have moved on while streamlink was working.
    if (targetRef.current !== target) return

    if (!result.ok) {
      setPhase({ kind: 'error', reason: result.reason, message: result.message })
      chatRef.current?.disconnect()
      setChatState('idle')
      return
    }

    setPhase({ kind: 'playing', stream: result.stream })
    liveMasterRef.current = result.stream.kind === 'vod' ? null : result.stream.masterPlaylist
    playerRef.current?.load(result.stream.masterPlaylist)
    syncRef.current?.reset()
    // Drop the previous channel's emote table. Until the new one arrives this
    // would otherwise render channel A's emotes inside channel B's chat.
    if (listRef.current) listRef.current.emotes = null

    if (result.stream.kind === 'vod') {
      // The live room is the wrong room: it is not what was said at the time, and
      // the sync clock would hold all of it anyway, since a VOD's PROGRAM-DATE-TIME
      // is the original broadcast and nothing arriving now ever catches up to it.
      chatRef.current?.disconnect()
      setChatState('idle')
      const broadcaster = result.stream.channel.login || null
      setChannel(broadcaster)
      vodIdRef.current = result.stream.video?.id ?? null
      vodLoginRef.current = broadcaster

      if (!chatClosedRef.current && vodIdRef.current) {
        listRef.current?.system(VOD_CHAT_NOTE)
        vodChatRef.current?.start(vodIdRef.current)
        // Replay draws through the same log, so third-party emotes apply to it.
        if (broadcaster) void loadEmotes(broadcaster)
      }
      return
    }

    vodIdRef.current = null
    vodLoginRef.current = null
    vodChatRef.current?.stop()

    if (!chatClosedRef.current && login) {
      listRef.current?.system(`Joining #${login}...`)
      chatRef.current?.connect(login, credentials)
      void loadEmotes(login)
    }
  }, [loadEmotes, credentials])

  const closeChat = useCallback((): void => {
    chatClosedRef.current = true
    setChatClosed(true)
    setChatBytes(0)
    localStorage.setItem(CHAT_CLOSED_KEY, '1')
    chatRef.current?.disconnect()
    vodChatRef.current?.stop()
    // Drop the message nodes too - a closed chat should not still be holding
    // 250 elements and their emote images.
    syncRef.current?.reset()
    setChatState('idle')
  }, [])

  const openChat = useCallback((): void => {
    chatClosedRef.current = false
    setChatClosed(false)
    setChatVisible(true)
    localStorage.removeItem(CHAT_CLOSED_KEY)
    const login = loginRef.current
    if (login) {
      syncRef.current?.reset()
      listRef.current?.system(`Joining #${login}...`)
      chatRef.current?.connect(login, credentials)
      void loadEmotes(login)
    } else if (vodRef.current && vodIdRef.current) {
      syncRef.current?.reset()
      listRef.current?.system(VOD_CHAT_NOTE)
      vodChatRef.current?.start(vodIdRef.current)
      if (vodLoginRef.current) void loadEmotes(vodLoginRef.current)
    }
  }, [loadEmotes, credentials])

  /**
   * Show/hide only, in every state. Reconnecting is deliberately NOT on this
   * button: it costs data, so it lives behind Connect in the panel itself.
   */
  const toggleChat = useCallback((): void => setChatVisible((v) => !v), [])

  const toggleChatSync = useCallback((): void => {
    setChatSync((v) => {
      writeFlag(CHAT_SYNC_OFF_KEY, v)
      syncRef.current?.setEnabled(!v)
      return !v
    })
  }, [])

  const toggleRailCollapsed = useCallback((): void => {
    setRailCollapsed((v) => {
      writeFlag(RAIL_COLLAPSED_KEY, !v)
      return !v
    })
  }, [setRailCollapsed])

  const toggleTheatre = useCallback((): void => {
    setTheatre((v) => {
      writeFlag(THEATRE_KEY, !v)
      return !v
    })
  }, [setTheatre])

  const toggleChatCollapsed = useCallback((): void => {
    setChatCollapsed((v) => {
      writeFlag(CHAT_COLLAPSED_KEY, !v)
      return !v
    })
  }, [setChatCollapsed])

  const cancel = useCallback((): void => {
    // Clearing the ref makes any in-flight resolve discard itself on return.
    targetRef.current = null
    loginRef.current = null
    setChannel(null)
    setPhase({ kind: 'idle' })
  }, [])

  /**
   * Turn the stream off without closing the app: video, chat and emotes all
   * let go, so nothing is downloading until you pick another channel.
   */
  const stop = useCallback((): void => {
    setStopRequested(false)
    liveArmedRef.current = false
    liveMasterRef.current = null
    void recordingRef.current?.cancel()
    setProfileLogin(null)
    // Clearing the ref also makes any in-flight resolve discard itself.
    targetRef.current = null
    vodRef.current = false
    vodIdRef.current = null
    vodLoginRef.current = null
    loginRef.current = null
    vodChatRef.current?.stop()
    // Hand back the VOD's CORS grant; nothing is playing that needs it.
    if (bridgeReady()) void bridgeRef.current.release().catch(() => undefined)
    setChannel(null)
    setPhase({ kind: 'idle' })
    playerRef.current?.stop()
    setLevels([])
    setActiveLevel(-1)
    setPlaying(false)
    setDvr({ start: 0, end: 0, current: 0 })
    chatRef.current?.disconnect()
    setChatState('idle')
    setChatBytes(0)
    syncRef.current?.reset()
    if (listRef.current) listRef.current.emotes = null
  }, [])

  const requestStop = useCallback((): void => {
    if (phase.kind !== 'idle') setStopRequested(true)
  }, [phase.kind])

  /** Re-run the token dance and swap the manifest without disturbing chat. */
  const refresh = useCallback(async (): Promise<void> => {
    if (recordingRef.current?.busy || recordingRef.current?.retained) return
    const target = targetRef.current
    if (!target) return
    let result: ResolveResult
    try {
      result = await withTimeout(
        bridgeRef.current.resolve(target.kind === 'vod' ? `videos/${target.id}` : target.login),
        RESOLVE_TIMEOUT_MS,
        'Twitch did not answer within 60 seconds.'
      )
    } catch {
      return // the stream is still playing; a failed refresh is not worth a teardown
    }
    if (targetRef.current !== target || recordingRef.current?.busy || recordingRef.current?.retained) return
    if (result.ok) {
      if (target.kind === 'channel') {
        liveMasterRef.current = result.stream.masterPlaylist
        // Recreating the player erases the DVR and forces anyone watching behind
        // back to live. Swap only the signed URLs, retaining the buffered timeline.
        if (!playerRef.current?.renewLiveUrls(result.stream.masterPlaylist)) {
          setPhase({ kind: 'error', reason: 'error', message: 'The stream qualities changed while renewing playback. Reopen the channel to continue.' })
          return
        }
      } else {
        playerRef.current?.load(result.stream.masterPlaylist, videoRef.current?.currentTime ?? 0)
      }
      setPhase({ kind: 'playing', stream: result.stream })
    } else {
      setPhase({ kind: 'error', reason: result.reason, message: result.message })
    }
  }, [])

  // -------------------------------------------------------------- wiring

  useEffect(() => {
    const video = videoRef.current
    const log = logRef.current
    if (!video || !log) return

    const list = new ChatList(log, 250, (pinned) => setShowJump(!pinned))
    list.twitch = twitchEmotesRef.current
    listRef.current = list
    // The player is created below; the clock reads it through the ref.
    const sync = new ChatSync(list, () => playerRef.current?.playingDate() ?? null, 250)
    sync.setEnabled(!readFlag(CHAT_SYNC_OFF_KEY))
    syncRef.current = sync

    // Replay runs on the video's own position rather than a wall clock, so it
    // needs no latency guess at all: a comment's offset IS where it belongs.
    const vodChat = new VodChat(
      list,
      () => (vodRef.current && video.duration > 0 ? video.currentTime : null),
      (id, offset) => window.slipstream.vodComments(id, offset),
      (state) => setVodChatState(state)
    )
    vodChatRef.current = vodChat

    const chat = new TwitchChat({
      onMessage: (m) => sync.push(m),
      onSystem: (t) => list.system(t),
      onState: setChatState,
      onIdentity: (identity) => setCanSend(identity !== null),
      onPurge: (login) => sync.purge(login)
    })
    chatRef.current = chat

    const player = new Player(video, {
      onLevels: (next) => {
        setLevels(next)
        if (recordingRef.current?.retained) return
        // Re-apply a remembered choice on every new stream. Matching on the label
        // is the point: "720p60" survives a channel change, index 2 does not.
        const wanted = pinnedRef.current
        const match = wanted ? next.find((l) => l.label === wanted) : undefined
        if (match) player.setLevel(match.index)
        else if (wanted) setPinnedLabel(null) // this channel does not offer it
      },
      onLevelSwitch: setActiveLevel,
      onError: (message) => {
        if (recordingRef.current?.retained) recordingRef.current.reportError(message)
        else setPhase({ kind: 'error', reason: 'error', message })
      },
      onStale: () => {
        if (recordingRef.current?.retained) recordingRef.current.reportError('Temporary buffer could not be read. Jump Live to return to the stream.')
        else if (!recordingRef.current?.busy) void refresh()
      }
    })
    playerRef.current = player
    const api = bridgeReady() ? bridgeRef.current.dvr() : undefined
    if (api) recordingRef.current = new PauseRecording(api, {
      suspend: () => player.suspendLoading(),
      restore: (play) => {
        player.resumeLoading()
        if (play) void video.play().catch(() => undefined)
      },
      load: (result, autoplay) => {
        liveArmedRef.current = false
        player.load(result.masterPlaylist, result.startAt, { autoplay, recorded: true })
      },
      changed: setRecording
    })

    const traffic = new EmoteTraffic()
    traffic.start()
    trafficRef.current = traffic

    return () => {
      liveArmedRef.current = false
      void recordingRef.current?.cancel()
      recordingRef.current = null
      traffic.stop()
      player.destroy()
      chat.disconnect()
      vodChat.destroy()
      sync.destroy()
      list.destroy()
      vodChatRef.current = null
      syncRef.current = null
      playerRef.current = null
      chatRef.current = null
      listRef.current = null
    }
  }, [refresh])

  // Only the mobile home supplies an initial selection. Mount the player first,
  // then resolve it; invalidate pending requests when returning home.
  useEffect(() => {
    if (!initialWatch) return
    setInput(initialWatch)
    void start(initialWatch)
    return () => { targetRef.current = null }
  }, [initialWatch, start])

  // The picture's shape, for sizing its box on desktop (see 09-stream-info.css).
  useEffect(() => {
    const video = videoRef.current
    const stage = stageRef.current
    if (!video || !stage) return
    const measure = (): void => {
      if (video.videoWidth && video.videoHeight) stage.style.setProperty('--video-ar', String(video.videoWidth / video.videoHeight))
    }
    video.addEventListener('loadedmetadata', measure)
    video.addEventListener('resize', measure)
    return () => {
      video.removeEventListener('loadedmetadata', measure)
      video.removeEventListener('resize', measure)
    }
  }, [])

  // video element -> react state
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const onPlay = (): void => {
      if (recordingRef.current?.busy) {
        recordingRef.current.resume()
        video.pause()
        return
      }
      recordingRef.current?.clearFailure()
      playerRef.current?.retryRecordedLoading()
      setPlaying(true)
    }
    const onPlaying = (): void => { liveArmedRef.current = true }
    const onPause = (): void => {
      setPlaying(false)
      if (!liveArmedRef.current || vodRef.current || !liveMasterRef.current) return
      const coordinator = recordingRef.current
      if (!coordinator || coordinator.state.kind !== 'idle') return
      const snapshot = playerRef.current?.pauseSnapshot()
      if (snapshot) coordinator.pause(snapshot)
      else coordinator.fail('Could not save this pause: the stream did not provide a playback timestamp.')
    }
    video.addEventListener('play', onPlay)
    video.addEventListener('playing', onPlaying)
    video.addEventListener('pause', onPause)
    return () => {
      video.removeEventListener('play', onPlay)
      video.removeEventListener('playing', onPlaying)
      video.removeEventListener('pause', onPause)
    }
  }, [])

  useEffect(() => {
    // Kind first: without a preload bridge dvr() would throw on mount.
    if (recording.kind !== 'recording') return
    const api = bridgeRef.current.dvr()
    if (!api) return
    const coordinator = recordingRef.current
    let cancelled = false
    let polling = false
    const tick = async (): Promise<void> => {
      if (polling) return
      polling = true
      try {
        await api.position(videoRef.current?.currentTime ?? 0)
        const status = await api.status()
        if (!cancelled && coordinator === recordingRef.current && status.error) coordinator?.reportError(status.error)
      } catch (error) {
        if (!cancelled) coordinator?.reportError(error instanceof Error ? error.message : String(error))
      } finally { polling = false }
    }
    const timer = setInterval(() => void tick(), 1000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [recording.kind])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.volume = volume
    // Every tab plays its sound unless it is muted from the tab bar.
    video.muted = muted || tabMuted
    localStorage.setItem(VOLUME_KEY, String(volume))
  }, [volume, muted, tabMuted])

  // The buffer's floor and the live edge both move on their own, and MSE fires
  // no event when they do, so the bar has to be driven by polling. timeupdate
  // alone is too coarse (~4Hz, and it stops while paused).
  useEffect(() => {
    if (phase.kind !== 'playing') return
    const video = videoRef.current
    const tick = (): void => {
      const next = playerRef.current?.seekableWindow()
      if (!next) return
      // Bail when nothing moved. Without this the control bar, chat pane and
      // favourites re-render four times a second while the video is paused,
      // for a bar that cannot have shifted a pixel.
      setDvr((prev) =>
        Math.abs(prev.current - next.current) < 0.1 &&
        Math.abs(prev.start - next.start) < 0.1 &&
        Math.abs(prev.end - next.end) < 0.1
          ? prev
          : next
      )
    }
    tick()
    const id = setInterval(tick, 250)
    video?.addEventListener('timeupdate', tick)
    return () => {
      clearInterval(id)
      video?.removeEventListener('timeupdate', tick)
    }
  }, [phase.kind])

  useEffect(() => {
    pinnedRef.current = pinnedLabel
  }, [pinnedLabel])

  useEffect(() => {
    if (!bridgeReady()) return
    void window.slipstream.auth.status().then(setAuth)
    return window.slipstream.auth.onChanged(setAuth)
  }, [])

  /**
   * Signing in or out mid-stream has to re-handshake: the token is only read
   * when the socket opens. Keyed on signed-in-ness, not on the whole status, so
   * a countdown tick does not drop the connection.
   */
  const signedIn = auth?.state === 'signed_in'
  // Always reachable while signed in, or there would be no way to sign out.
  const showSignIn = signedIn || !hideSignIn
  const wasSignedIn = useRef(signedIn)
  useEffect(() => {
    if (wasSignedIn.current === signedIn) return
    wasSignedIn.current = signedIn
    const login = loginRef.current
    if (login && !chatClosedRef.current) chatRef.current?.connect(login, credentials)
  }, [signedIn, credentials])

  useEffect(() => {
    if (chatClosed) return
    const id = setInterval(() => {
      // Replay's payload belongs in the same readout as the socket's: it answers
      // the same question, "what is chat costing me".
      setChatBytes(
        vodRef.current
          ? (vodChatRef.current?.bytesReceived ?? 0)
          : (chatRef.current?.bytesReceived ?? 0)
      )
      setEmoteBytes(trafficRef.current?.total ?? 0)
    }, 1000)
    return () => clearInterval(id)
  }, [chatClosed])

  useEffect(() => {
    if (!active) return
    document.title = phase.kind === 'playing' ? `${phase.stream.channel.author} - Slipstream` : 'Slipstream'
  }, [phase, active])

  useEffect(() => {
    const info: Omit<TabInfo, 'avatar'> & { login: string | null } =
      phase.kind === 'playing'
        ? { label: phase.stream.channel.author, state: phase.stream.kind === 'vod' ? 'vod' : 'live', login: phase.stream.channel.login }
        : phase.kind === 'resolving'
          ? { label: phase.channel, state: 'loading', login: channel }
          : phase.kind === 'error'
            ? { label: channel ?? 'Error', state: 'error', login: channel }
            : { label: profileLogin ?? 'New tab', state: 'idle', login: profileLogin }
    const avatar = info.login ? (rows.find((r) => r.login === info.login)?.avatar ?? null) : null
    onInfoRef.current?.({ label: info.label, state: info.state, avatar })
  }, [phase, channel, profileLogin, rows])

  // A new, empty tab is for typing a channel: put the cursor in the search box.
  useEffect(() => {
    if (tabBar && active && phase.kind === 'idle' && !profileLogin) inputRef.current?.focus()
  }, [tabBar, active, phase.kind, profileLogin])

  // ----------------------------------------------------------- shortcuts

  const seek = useCallback((delta: number): void => {
    const video = videoRef.current
    if (video) playerRef.current?.seekTo(video.currentTime + delta)
  }, [])

  const togglePlay = useCallback((): void => {
    const video = videoRef.current
    if (!video) return
    if (recordingRef.current?.togglePreparing()) return
    if (video.paused) {
      if (recordingRef.current?.resume()) return
      playerRef.current?.retryRecordedLoading()
      void video.play().catch(() => undefined)
    }
    else video.pause()
  }, [])

  const jumpLive = useCallback((): void => {
    const coordinator = recordingRef.current
    const target = targetRef.current
    if (!coordinator || coordinator.state.kind === 'idle' || coordinator.state.kind === 'unavailable') {
      playerRef.current?.seekToLive()
      return
    }
    liveArmedRef.current = false
    // Release media readers before Windows removes the recorded segments.
    playerRef.current?.stop()
    void coordinator.cancel().then(async () => {
      if (targetRef.current !== target || target?.kind !== 'channel') return
      try {
        const result = await withTimeout(bridgeRef.current.resolve(target.login), RESOLVE_TIMEOUT_MS, 'Twitch did not answer within 60 seconds.')
        if (targetRef.current !== target) return
        if (!result.ok) {
          setPhase({ kind: 'error', reason: result.reason, message: result.message })
          return
        }
        liveMasterRef.current = result.stream.masterPlaylist
        setPhase({ kind: 'playing', stream: result.stream })
        playerRef.current?.load(result.stream.masterPlaylist)
      } catch (error) {
        if (targetRef.current === target) setPhase({ kind: 'error', reason: 'error', message: error instanceof Error ? error.message : String(error) })
      }
    })
  }, [])

  useShortcuts({
    blocked: stopRequested || !active,
    togglePlay,
    seek,
    // A VOD has no live edge; L would jump to its last second.
    jumpLive: () => { if (!vodRef.current) jumpLive() },
    toggleMute: () => setMuted((v) => !v),
    toggleChat,
    // In theatre, B brings the favourites back the way the toolbar button does.
    toggleRail: () => {
      if (inTheatre) { toggleTheatre(); if (!railVisible) toggleRailVisible() } else toggleRailVisible()
    },
    requestStop,
    toggleHud: () => setHudVisible((v) => !v),
    resetZoom,
    toggleTheatre: desktop ? toggleTheatre : undefined,
    leaveTheatre: desktop && theatre ? toggleTheatre : undefined
  })

  // --------------------------------------------------------------- view

  const stream = phase.kind === 'playing' ? phase.stream : null
  const browse = (raw: string): void => {
    const target = parseWatchInput(raw)
    if (!target || target.kind === 'vod') { void start(raw); return }
    stop()
    setInput(target.login)
    setProfileLogin(target.login)
  }

  const toggleChatPanel = (): void => {
    if (!chatVisible) toggleChat()
    if (chatVisible || chatCollapsed) toggleChatCollapsed()
  }
  const toggleRailVisible = (): void => setRailVisible((visible) => {
    localStorage.setItem(RAIL_KEY, visible ? '0' : '1')
    return !visible
  })
  const isFavourite = channel !== null && favourites.includes(channel)
  const toggleFavourite = (): void => {
    if (channel) void mutateFavourites(isFavourite ? window.slipstream.favourites.remove : window.slipstream.favourites.add, channel)
  }
  /** Theatre mode folds the favourites column away (desktop only). */
  const inTheatre = desktop && theatre
  const railShown = railVisible && !inTheatre

  const controls = (
    <Controls
      fullscreenTarget={stageRef}
      theatre={theatre}
      onTheatre={desktop ? toggleTheatre : undefined}
      ready={phase.kind === 'playing'}
      vod={phase.kind === 'playing' && phase.stream.kind === 'vod'}
      storyboard={phase.kind === 'playing' ? phase.stream.video?.storyboard : null}
      playing={recording.kind === 'preparing' ? !!recording.resumeRequested : playing}
      onPlayPause={togglePlay}
      onStop={requestStop}
      canStop={phase.kind !== 'idle'}
      onSeek={seek}
      dvr={dvr}
      onSeekTo={(time) => playerRef.current?.seekTo(time)}
      onJumpLive={jumpLive}
      recording={recording}
      volume={volume}
      muted={muted}
      onVolume={(v) => {
        setVolume(v)
        if (v > 0) setMuted(false)
      }}
      onToggleMute={() => setMuted((v) => !v)}
      levels={levels}
      pinnedLabel={pinnedLabel}
      activeLevel={activeLevel}
      onPick={(label) => {
        pinnedRef.current = label
        setPinnedLabel(label)
        if (label === null) {
          localStorage.removeItem(QUALITY_KEY)
          playerRef.current?.setLevel(-1)
        } else {
          localStorage.setItem(QUALITY_KEY, label)
          const match = levels.find((l) => l.label === label)
          if (match) playerRef.current?.setLevel(match.index)
        }
      }}
    />
  )
  const chatShown = !(chatCollapsed || !chatVisible)

  const menu = (
    <ChatMenu
      channel={channel}
      favourite={channel !== null && favourites.includes(channel)}
      onFavourite={() => {
        if (channel) void mutateFavourites(
          favourites.includes(channel) ? window.slipstream.favourites.remove : window.slipstream.favourites.add,
          channel
        )
      }}
      railVisible={railVisible}
      onRail={toggleRailVisible}
      showSignIn={showSignIn}
      canSignIn={!!auth}
      accountLabel={signedIn ? `Account: ${auth?.user?.display ?? 'Twitch'}` : 'Sign in to Twitch'}
      onSignIn={() => setShowSignInSheet(true)}
      onSignOut={signedIn ? () => void window.slipstream.auth.signOut().then(setAuth) : undefined}
      hudVisible={hudVisible}
      onHud={() => setHudVisible((visible) => !visible)}
      collapsed={chatCollapsed || !chatVisible}
      onCollapse={toggleChatPanel}
      vod={phase.kind === 'playing' && phase.stream.kind === 'vod'}
      synced={chatSync}
      onSync={toggleChatSync}
      emotesOn={twitchEmotes || emoteProviders.length > 0}
      onEmotes={() => setAllEmotes(!(twitchEmotes || emoteProviders.length > 0))}
      emoteBytes={emoteBytes}
      bytes={chatBytes}
      closed={chatClosed}
      onConnection={chatClosed ? openChat : closeChat}
      onTour={desktop ? startTour : undefined}
      onHelp={() => openLink(HELP_URL)}
    />
  )

  return (
    <div
      className={`app ${tabBar ? 'has-tabs' : ''} ${profileLogin ? 'is-browsing' : ''} ${railShown ? '' : 'rail-hidden'} ${inTheatre ? 'is-theatre' : ''} ${railCollapsed ? 'rail-collapsed' : ''} ${chatCollapsed || !chatVisible ? 'chat-collapsed' : ''}`}
    >
      <header className="titlebar">
        {onHome && <button className="mobile-back" aria-label="Back to home" onClick={() => { stop(); onHome() }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14" /></svg>
        </button>}
        <div className="wordmark">
          <span className="dot" />
          Slipstream
        </div>

        <SearchForm inputRef={inputRef} value={input} onChange={setInput} onSubmit={browse} />

        {tabBar ? (
          // Chrome-style: the panel toggles, then the menu. Favouriting lives in
          // the channel info under (or, in theatre, over) the picture.
          <div className="toolbar-actions">
            <MoreAppsButton />
            <button className={`toolbar-btn ${railShown ? 'is-on' : ''}`}
              onClick={() => {
                // In theatre mode the column is folded away; asking for it leaves theatre.
                if (inTheatre) { toggleTheatre(); if (!railVisible) toggleRailVisible() } else toggleRailVisible()
              }}
              title={`${railShown ? 'Hide' : 'Show'} favourites  (B)`} aria-label="Show favourites" aria-pressed={railShown}>
              <Rail size={18} />
            </button>
            <button className={`toolbar-btn ${chatShown ? 'is-on' : ''}`} onClick={toggleChatPanel}
              title={`${chatShown ? 'Collapse' : 'Expand'} chat`} aria-label="Show chat" aria-pressed={chatShown}>
              <ChatBubble size={18} />
            </button>
            <button className="toolbar-btn toolbar-help" onClick={() => openLink(HELP_ME_URL)}
              title="Help me, on Peter’s Cave" aria-label="Help me, on Peter’s Cave">
              <Heart size={18} />
            </button>
            {menu}
          </div>
        ) : <WindowControls />}
      </header>

      {/* With tabs, the top row is the browser-style tab strip and the window
          buttons; the wordmark and search sit in the row below it. */}
      {tabBar && (
        <div className="tab-row">
          {tabBar}
          <WindowControls />
        </div>
      )}

      <Favourites
        channels={rows}
        following={following}
        current={channel}
        collapsed={railCollapsed}
        onToggleCollapsed={toggleRailCollapsed}
        onPick={(login) => void start(login)}
        onPickNewTab={onOpenInNewTab}
        onRemove={(login) => void mutateFavourites(window.slipstream.favourites.remove, login)}
        onAdd={(login) => void mutateFavourites(window.slipstream.favourites.add, login)}
      />

      <main className={`stage glass-frame${desktop ? ' is-desktop' : ''}${inTheatre ? ' is-theatre' : ''}${playing ? '' : ' is-paused'}${phase.kind === 'playing' ? '' : ' no-video'}${fullscreenControlsHidden && !stopRequested ? ' controls-hidden' : ''}${cursorIdle ? ' is-idle' : ''}`} ref={stageRef}>
        {profileLogin && <div className="channel-profile-scroll"><ChannelProfile key={profileLogin} login={profileLogin}
          favourites={favourites} onFavouritesChange={updateProfileFavourites}
          onWatchLive={() => void start(profileLogin)} onPickVod={(id) => void start(`videos/${id}`)} /></div>}
        {stream && !desktop && (
          <header className="now-playing">
            {stream.kind === 'vod' ? (
              <span className="vod-dot" title={vodAge(stream.video?.recordedAt)}>
                vod
              </span>
            ) : (
              <span className="live-dot">live</span>
            )}
            <span className="who" title={stream.channel.author}>{stream.channel.author}</span>
            <span className="what" title={stream.channel.title ?? undefined}>
              {stream.channel.category ? `${stream.channel.category} - ` : ''}
              {stream.channel.title}
            </span>
          </header>
        )}
        {/* On desktop the area centres a box the exact shape of the picture, so the
            controls and the theatre card sit on the picture, not on black bars. */}
        <div className="video-area">
        <div className="video-wrap" ref={wrapRef}>
          <video ref={videoRef} playsInline />
          {zoom.scale > 1 && (
            <button className="zoom-badge" onClick={zoom.reset} title="Reset zoom  (0)">
              {zoom.scale.toFixed(1)}x
              <span>Reset</span>
            </button>
          )}
          {phase.kind === 'idle' && <Placeholder kind="idle" />}
          {phase.kind === 'resolving' && (
            <Placeholder kind="resolving" channel={phase.channel} onCancel={cancel} />
          )}
          {phase.kind === 'error' && (
            <Placeholder
              kind="error"
              reason={phase.reason}
              message={phase.message}
              onRetry={channel ? () => void start(channel) : undefined}
              login={channel ?? undefined}
              onPickVod={(id) => void start(`videos/${id}`)}
              favourites={favourites}
              onFavouritesChange={updateProfileFavourites}
            />
          )}
          {hudVisible && <MemoryHud />}
          {desktop && controls}
        </div>
        </div>
        {/* Theatre: the card hangs from the player's top edge, not the picture's. */}
        {desktop && stream && inTheatre && (
          <StreamInfo stream={stream} variant="card" favourite={isFavourite} onFavourite={toggleFavourite} />
        )}
        {desktop && stream && !inTheatre && (
          <StreamInfo stream={stream} variant="bar" favourite={isFavourite} onFavourite={toggleFavourite} />
        )}

        {!desktop && controls}
        <StopConfirmation
          open={stopRequested}
          hasBuffer={recording.kind === 'preparing' || recording.kind === 'recording'}
          onCancel={() => setStopRequested(false)}
          onConfirm={stop}
        />
      </main>

      {desktop && !inTheatre && !profileLogin && stream && (
        <StageVods login={stream.channel.login} exclude={stream.video?.id} stageRef={stageRef}
          onPick={(id) => void start(`videos/${id}`)} />
      )}

      <ChatPane
        menu={tabBar ? null : menu}
        logRef={logRef}
        state={chatState}
        channel={channel}
        collapsed={chatCollapsed || !chatVisible}
        onToggleCollapsed={toggleChatPanel}
        showJump={showJump}
        onJump={() => listRef.current?.jumpToLatest()}
        closed={chatClosed}
        onConnect={openChat}
        vod={phase.kind === 'playing' && phase.stream.kind === 'vod'}
        vodState={vodChatState}
        signedIn={signedIn}
        showSignIn={showSignIn}
        canSend={canSend}
        onSend={(text) => chatRef.current?.say(text) ?? false}
        onSignIn={() => setShowSignInSheet(true)}
      />

      {showSignInSheet && auth && (
        <SignIn
          status={auth}
          onClose={() => setShowSignInSheet(false)}
          onSetClientId={(value) => void window.slipstream.auth.setClientId(value).then(setAuth)}
          onBegin={() => void window.slipstream.auth.begin().then(setAuth)}
          onCancel={() => void window.slipstream.auth.cancel().then(setAuth)}
          onSignOut={() => void window.slipstream.auth.signOut().then(setAuth)}
          onHide={() => {
            localStorage.setItem(HIDE_SIGNIN_KEY, '1')
            setHideSignIn(true)
            setShowSignInSheet(false)
          }}
        />
      )}
    </div>
  )
}
