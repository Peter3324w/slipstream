import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import type { ResolveResult } from '@shared/types'
import { parseWatchInput, type WatchTarget } from '@shared/channel'
import { Player } from './player/hls'
import { useVideoZoom } from './player/zoom'
import { useFullscreenControls } from './player/useFullscreenControls'
import { useChatOverlay } from './player/useChatOverlay'
import { useIdleCursor } from './player/useIdleCursor'
import { useQuality } from './player/useQuality'
import { useDvrWindow } from './player/useDvrWindow'
import { useVolume } from './player/useVolume'
import { useVideoAspect } from './player/useVideoAspect'
import { TwitchChat, type ChatState } from './chat/irc'
import { ChatList } from './chat/messageList'
import { ChatSync } from './chat/sync'
import { VodChat, type VodChatState } from './chat/vodChat'
import { EmoteTraffic } from './chat/emotes'
import { useEmoteSettings } from './chat/useEmoteSettings'
import { ChatPane } from './components/ChatPane'
import { StageVods } from './components/StageVods'
import { Controls } from './components/Controls'
import { MiniPlayer } from './components/MiniPlayer'
import { StageMenu } from './components/StageMenu'
import { StopConfirmation } from './components/StopConfirmation'
import { MemoryHud } from './components/MemoryHud'
import { ChatMenu } from './components/ChatMenu'
import { Favourites } from './components/Favourites'
import { SignIn } from './components/SignIn'
import { Placeholder } from './components/Placeholder'
import { ChannelProfile } from './components/ChannelProfile'
import { WindowControls } from './components/WindowControls'
import { Titlebar } from './components/Titlebar'
import type { PlayerView } from './player/playerView'
import { useVodResume, vodResumeAt } from './player/useVodResume'
import { StreamInfo } from './components/StreamInfo'
import { bridgeReady, readFlag, RESOLVE_TIMEOUT_MS, tabBridge, withTimeout, writeFlag } from './lib/appHelpers'
import { HELP_URL, openLink } from './onboarding/links'
import { startTour } from './onboarding/Onboarding'
import { useFavourites } from './lib/useFavourites'
import { useFollowing } from './lib/useFollowing'
import { useShortcuts } from './lib/useShortcuts'
import { useLayout } from './lib/useLayout'
import { useAuth } from './lib/useAuth'
import { useTabChrome, type Phase, type TabInfo } from './lib/useTabChrome'

export type { TabInfo }

/*
 * One tab's player: the stream it is watching, its chat, and the panels around
 * them. The session flow - start, stop, refresh, Jump Live and the wiring of
 * player and chat - stays here because each step touches all
 * of them; everything around it lives in its own hook or component.
 */

const CHAT_CLOSED_KEY = 'slipstream.chatClosed'
/** Stored as "off" only; sync is the default. */
const CHAT_SYNC_OFF_KEY = 'slipstream.chatSyncOff'

/** Said once, in the log, so replay is never mistaken for a live room. */
const VOD_CHAT_NOTE = 'Replaying chat as it was said. Pause or seek and it follows the video.'

interface AppProps {
  initialWatch?: string
  onHome?: () => void
  /** The phone's own controls, drawn over the player in place of the desktop's. */
  overlay?: ComponentType<PlayerView>
  /** Which tab this is, so main keeps each tab's stream apart. */
  slot?: string
  /** False while another tab is in front: shortcuts and title are left to it. */
  active?: boolean
  /** Muted from the tab bar's speaker button; a background tab otherwise keeps its sound. */
  tabMuted?: boolean
  /** The tab bar, drawn above the player and chat. */
  tabBar?: ReactNode
  onInfo?: (info: TabInfo) => void
  /** The phone: whether it is held sideways, its fullscreen, and how to turn it back. */
  phone?: { sideways: boolean; turnUpright?: () => void }
  /** Ctrl+click or middle-click on a favourite. */
  onOpenInNewTab?: (login: string) => void
}

export default function App({
  initialWatch, onHome, overlay: Overlay, slot = 'main', active = true, tabMuted = false, tabBar, onInfo, phone, onOpenInNewTab
}: AppProps = {}): React.JSX.Element {
  /** The tabbed desktop window, as opposed to the phone app's single player. */
  const desktop = tabBar !== undefined
  // A ref, so the callbacks below stay stable; the slot never changes for a tab.
  const bridgeRef = useRef(tabBridge(slot))
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const fullscreenControlsHidden = useFullscreenControls(stageRef)
  const chatPaneRef = useRef<HTMLElement>(null)
  const zoom = useVideoZoom(wrapRef, videoRef)
  const resetZoom = zoom.reset
  useVideoAspect(videoRef, stageRef)
  const logRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<Player | null>(null)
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
  const { levels, setLevels, activeLevel, setActiveLevel, pinnedLabel, setPinnedLabel, pinnedRef, pick } = useQuality(playerRef)
  const [playing, setPlaying] = useState(false)
  // Desktop: the mouse fades off a playing picture after 4 s of rest.
  const cursorIdle = useIdleCursor(stageRef, desktop && playing && !profileLogin)
  const { dvr, resetDvr } = useDvrWindow(playerRef, videoRef, phase.kind === 'playing')
  const { volume, muted, changeVolume, toggleMute } = useVolume(videoRef, tabMuted, !desktop)
  const [chatState, setChatState] = useState<ChatState>('idle')
  const [showJump, setShowJump] = useState(false)
  const { favourites, rows, mutateFavourites, setSavedFavourites: updateProfileFavourites } = useFavourites()
  const following = useFollowing()
  const layout = useLayout(desktop)
  const { inTheatre, toggleTheatre, toggleChat, showChat } = layout
  // The phone's chat button hides chat wherever it is, over the video included.
  const chatOverlay = useChatOverlay(stageRef, chatPaneRef, desktop ? undefined : !!phone?.sideways, !desktop && layout.chatFolded)
  /** From the fullscreen menu. Hidden chat comes back, over the video. */
  const toggleChatOver = (): void => {
    if (!desktop && layout.chatFolded) {
      layout.toggleChatPanel()
      if (chatOverlay.on) return
    }
    chatOverlay.toggle()
  }
  /** Chat held back to the frame on screen, so pausing or rewinding moves it too. */
  const [chatSync, setChatSync] = useState(() => !readFlag(CHAT_SYNC_OFF_KEY))

  const account = useAuth()
  const { setAuth, signedIn } = account
  /** Set from USERSTATE: Twitch accepting the token is what makes sending real. */
  const [canSend, setCanSend] = useState(false)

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
  const { emotesOn, twitchEmotesRef, loadEmotes, setAllEmotes } = useEmoteSettings(listRef, loginRef, vodLoginRef)

  useTabChrome({ phase, channel, profileLogin, rows, active, tabbed: !!tabBar, onInfo, inputRef })

  /**
   * Handed to the chat client, which calls it on every connect and reconnect.
   * Deliberately a function rather than a value: the token is fetched from main
   * at the moment it is needed and never parked in renderer state.
   */
  const credentials = useCallback(async () => {
    if (!bridgeReady()) return null
    return window.slipstream.auth.chatCredentials()
  }, [])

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
    resetDvr()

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
    playerRef.current?.load(result.stream.masterPlaylist, vodResumeAt(result.stream.video?.id))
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
  }, [loadEmotes, credentials, setLevels, setActiveLevel, resetDvr])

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
    showChat()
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
  }, [loadEmotes, credentials, showChat])


  const toggleChatSync = useCallback((): void => {
    setChatSync((v) => {
      writeFlag(CHAT_SYNC_OFF_KEY, v)
      syncRef.current?.setEnabled(!v)
      return !v
    })
  }, [])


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
    resetDvr()
    chatRef.current?.disconnect()
    setChatState('idle')
    setChatBytes(0)
    syncRef.current?.reset()
    if (listRef.current) listRef.current.emotes = null
  }, [setLevels, setActiveLevel, resetDvr])

  const requestStop = useCallback((): void => {
    if (phase.kind !== 'idle') setStopRequested(true)
  }, [phase.kind])

  /** Re-run the token dance and swap the manifest without disturbing chat. */
  const refresh = useCallback(async (): Promise<void> => {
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
      // The stream is still playing; a failed refresh is not worth a teardown.
      if (targetRef.current === target) playerRef.current?.refreshFailed()
      return
    }
    if (targetRef.current !== target) return
    // Twitch could not be reached, which says nothing about the stream itself.
    if (!result.ok && (result.reason === 'error' || result.reason === 'streamlink_missing')) {
      playerRef.current?.refreshFailed()
      return
    }
    if (result.ok) {
      if (target.kind === 'channel') {
        // Recreating the player erases the DVR and forces anyone watching behind
        // back to live. Swap only the signed URLs, retaining the buffered timeline.
        if (!playerRef.current?.renewLiveUrls(result.stream.masterPlaylist)) {
          setPhase({ kind: 'error', reason: 'error', message: 'The stream qualities changed while renewing playback. Reopen the channel to continue.' })
          return
        }
      } else {
        // Zero means it expired before it ever started, so the saved place still stands.
        playerRef.current?.load(result.stream.masterPlaylist, videoRef.current?.currentTime || vodResumeAt(target.id) || 0)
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
        // Re-apply a remembered choice on every new stream. Matching on the label
        // is the point: "720p60" survives a channel change, index 2 does not.
        const wanted = pinnedRef.current
        const match = wanted ? next.find((l) => l.label === wanted) : undefined
        if (match) player.setLevel(match.index)
        else if (wanted) setPinnedLabel(null) // this channel does not offer it
      },
      onLevelSwitch: setActiveLevel,
      onError: (message) => setPhase({ kind: 'error', reason: 'error', message }),
      onStale: () => void refresh()
    })
    playerRef.current = player

    const traffic = new EmoteTraffic()
    traffic.start()
    trafficRef.current = traffic

    return () => {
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
  }, [refresh, setLevels, setActiveLevel, setPinnedLabel, pinnedRef, twitchEmotesRef])

  // Only the mobile home supplies an initial selection. Mount the player first,
  // then resolve it; invalidate pending requests when returning home.
  useEffect(() => {
    if (!initialWatch) return
    setInput(initialWatch)
    void start(initialWatch)
    return () => { targetRef.current = null }
  }, [initialWatch, start])

  // video element -> react state
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const onPlay = (): void => setPlaying(true)
    const onPause = (): void => setPlaying(false)
    video.addEventListener('play', onPlay)
    video.addEventListener('pause', onPause)
    return () => {
      video.removeEventListener('play', onPlay)
      video.removeEventListener('pause', onPause)
    }
  }, [])

  /**
   * Signing in or out mid-stream has to re-handshake: the token is only read
   * when the socket opens. Keyed on signed-in-ness, not on the whole status, so
   * a countdown tick does not drop the connection.
   */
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

  // ----------------------------------------------------------- shortcuts

  const seek = useCallback((delta: number): void => {
    const video = videoRef.current
    if (video) playerRef.current?.seekTo(video.currentTime + delta)
  }, [])

  const togglePlay = useCallback((): void => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => undefined)
    else video.pause()
  }, [])

  const jumpLive = useCallback((): void => {
    playerRef.current?.seekToLive()
  }, [])

  useShortcuts({
    blocked: stopRequested || !active,
    togglePlay,
    seek,
    // A VOD has no live edge; L would jump to its last second.
    jumpLive: () => { if (!vodRef.current) jumpLive() },
    toggleMute,
    toggleChat: chatOverlay.fullscreen ? chatOverlay.toggle : toggleChat,
    // In theatre, B brings the favourites back the way the toolbar button does.
    toggleRail: layout.toggleRail,
    requestStop,
    toggleHud: () => setHudVisible((v) => !v),
    resetZoom,
    toggleTheatre: desktop && !profileLogin ? toggleTheatre : undefined,
    leaveTheatre: desktop && layout.theatre ? toggleTheatre : undefined
  })

  // --------------------------------------------------------------- view

  const stream = phase.kind === 'playing' ? phase.stream : null
  const vod = stream?.kind === 'vod'
  useVodResume(videoRef, stream?.video?.id)
  /** A channel's page is open and the stream plays on in its corner. */
  const mini = desktop && profileLogin !== null && stream !== null
  const browse = (raw: string): void => {
    const target = parseWatchInput(raw)
    if (!target || target.kind === 'vod') { void start(raw); return }
    if (!mini) stop()
    setInput(target.login)
    setProfileLogin(target.login)
  }

  /** From the picture or name on the player. The stream shrinks to the corner. */
  const openProfile = (login: string): void => {
    if (document.fullscreenElement) void document.exitFullscreen()
    if (inTheatre) toggleTheatre()
    resetZoom()
    setInput(login)
    setProfileLogin(login)
  }
  const expandMini = (): void => setProfileLogin(null)
  /** Ends the stream but stays on the page. */
  const closeMini = (): void => { stop(); setProfileLogin(profileLogin) }
  // Asked for what is already in the corner: bring it back rather than reload it.
  const watchFromProfile = (login: string): void => {
    if (mini && !vod && stream.channel.login === login) expandMini()
    else void start(login)
  }
  const pickFromProfile = (id: string): void => {
    if (mini && stream.video?.id === id) expandMini()
    else void start(`videos/${id}`)
  }

  const isFavourite = channel !== null && favourites.includes(channel)
  const toggleFavourite = (): void => {
    if (channel) void mutateFavourites(isFavourite ? window.slipstream.favourites.remove : window.slipstream.favourites.add, channel)
  }

  /** The phone leaves the player altogether; there is no idle player to go back to. */
  const leave = (): void => { stop(); onHome?.() }

  const controls = (
    <Controls
      fullscreenTarget={stageRef}
      theatre={layout.theatre}
      onTheatre={desktop ? toggleTheatre : undefined}
      ready={phase.kind === 'playing'}
      vod={vod}
      storyboard={stream ? stream.video?.storyboard : null}
      playing={playing}
      onPlayPause={togglePlay}
      onStop={requestStop}
      canStop={phase.kind !== 'idle'}
      onSeek={seek}
      dvr={dvr}
      onSeekTo={(time) => playerRef.current?.seekTo(time)}
      onJumpLive={jumpLive}
      volume={volume}
      muted={muted}
      onVolume={changeVolume}
      onToggleMute={toggleMute}
      levels={levels}
      pinnedLabel={pinnedLabel}
      activeLevel={activeLevel}
      onPick={pick}
    />
  )

  const menu = (
    <ChatMenu
      channel={channel}
      favourite={isFavourite}
      onFavourite={toggleFavourite}
      railVisible={layout.railVisible}
      onRail={layout.toggleRailVisible}
      showSignIn={account.showSignIn}
      canSignIn={!!account.auth}
      accountLabel={signedIn ? `Account: ${account.auth?.user?.display ?? 'Twitch'}` : 'Sign in to Twitch'}
      onSignIn={account.openSheet}
      onSignOut={signedIn ? () => void window.slipstream.auth.signOut().then(setAuth) : undefined}
      hudVisible={hudVisible}
      onHud={() => setHudVisible((visible) => !visible)}
      collapsed={layout.chatFolded}
      onCollapse={layout.toggleChatPanel}
      vod={vod}
      synced={chatSync}
      onSync={toggleChatSync}
      emotesOn={emotesOn}
      onEmotes={() => setAllEmotes(!emotesOn)}
      emoteBytes={emoteBytes}
      bytes={chatBytes}
      closed={chatClosed}
      onConnection={chatClosed ? openChat : closeChat}
      onTour={desktop ? startTour : undefined}
      onHelp={() => openLink(HELP_URL)}
    />
  )

  const stage = (
    <main className={`stage glass-frame${desktop ? ' is-desktop' : ''}${inTheatre ? ' is-theatre' : ''}${playing ? '' : ' is-paused'}${phase.kind === 'playing' && !profileLogin ? '' : ' no-video'}${mini ? ' has-mini' : ''}${fullscreenControlsHidden && !stopRequested ? ' controls-hidden' : ''}${cursorIdle ? ' is-idle' : ''}`} ref={stageRef}>
      {profileLogin && <div className="channel-profile-scroll"><ChannelProfile key={profileLogin} login={profileLogin}
        favourites={favourites} onFavouritesChange={updateProfileFavourites}
        onWatchLive={() => watchFromProfile(profileLogin)} onPickVod={pickFromProfile} /></div>}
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
          <Placeholder kind="resolving" channel={phase.channel} onCancel={desktop ? cancel : leave} />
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
        {desktop && !mini && controls}
        {mini && (
          <MiniPlayer name={stream.channel.author} playing={playing} onPlayPause={togglePlay} onExpand={expandMini} onClose={closeMini} />
        )}
      </div>
      </div>
      {/* Theatre: the card hangs from the player's top edge, not the picture's. */}
      {desktop && stream && inTheatre && (
        <StreamInfo stream={stream} variant="card" favourite={isFavourite} onFavourite={toggleFavourite} onProfile={openProfile} />
      )}
      {desktop && stream && !inTheatre && (
        <StreamInfo stream={stream} variant="bar" favourite={isFavourite} onFavourite={toggleFavourite} onProfile={openProfile} />
      )}

      {Overlay && (
        <Overlay
          stream={stream}
          playing={playing}
          dvr={dvr}
          muted={muted}
          levels={levels}
          activeLevel={activeLevel}
          pinnedLabel={pinnedLabel}
          favourite={isFavourite}
          chatShown={!layout.chatFolded}
          chatClosed={chatClosed}
          chatSync={chatSync}
          emotesOn={emotesOn}
          onLeave={leave}
          onPlayPause={togglePlay}
          onSeek={seek}
          onSeekTo={(time) => playerRef.current?.seekTo(time)}
          onJumpLive={jumpLive}
          onToggleMute={toggleMute}
          onPickQuality={pick}
          onFavourite={toggleFavourite}
          onToggleChat={layout.toggleChatPanel}
          onChatConnection={chatClosed ? openChat : closeChat}
          onToggleSync={toggleChatSync}
          onToggleEmotes={() => setAllEmotes(!emotesOn)}
        />
      )}
      {chatOverlay.fullscreen && (
        <StageMenu target={stageRef} touch={!desktop} items={[
          { label: 'Chat over the video', hint: 'C', checked: chatOverlay.showing, run: toggleChatOver },
          { label: playing ? 'Pause' : 'Play', hint: 'Space', separated: true, run: togglePlay },
          { label: muted ? 'Unmute' : 'Mute', hint: 'M', run: toggleMute },
          ...(vod ? [] : [{ label: 'Jump to live', hint: 'L', run: jumpLive }]),
          ...(desktop
            ? [{ label: 'Exit fullscreen', hint: 'Esc', separated: true, run: () => void document.exitFullscreen().catch(() => undefined) }]
            : phone?.turnUpright ? [{ label: 'Exit fullscreen', separated: true, run: phone.turnUpright }] : [])
        ]} />
      )}
      <StopConfirmation
        open={stopRequested}
        onCancel={() => setStopRequested(false)}
        onConfirm={mini ? closeMini : stop}
      />
    </main>
  )

  return (
    <div
      className={`app ${tabBar ? 'has-tabs' : ''} ${profileLogin ? 'is-browsing' : ''} ${layout.railShown ? '' : 'rail-hidden'} ${inTheatre ? 'is-theatre' : ''} ${layout.railCollapsed ? 'rail-collapsed' : ''} ${layout.chatFolded && !chatOverlay.showing ? 'chat-collapsed' : ''}`}
    >
      {desktop && <Titlebar
        inputRef={inputRef}
        search={input}
        onSearch={setInput}
        onSubmit={browse}
        tabbed={!!tabBar}
        railShown={layout.railShown}
        onRail={layout.toggleRail}
        chatShown={!layout.chatFolded}
        onChat={layout.toggleChatPanel}
        menu={menu}
      />}

      {/* With tabs, the top row is the browser-style tab strip and the window
          buttons; the wordmark and search sit in the row below it. */}
      {tabBar && (
        <div className="tab-row">
          {tabBar}
          <WindowControls />
        </div>
      )}

      {desktop && <Favourites
        channels={rows}
        following={following}
        current={channel}
        collapsed={layout.railCollapsed}
        onToggleCollapsed={layout.toggleRailCollapsed}
        onPick={(login) => void start(login)}
        onPickNewTab={onOpenInNewTab}
        onRemove={(login) => void mutateFavourites(window.slipstream.favourites.remove, login)}
        onAdd={(login) => void mutateFavourites(window.slipstream.favourites.add, login)}
      />}

      {/* Desktop: the player fills the column and the past broadcasts sit below
          it, a scroll away. */}
      {desktop ? (
        <div className="stage-scroll">
          {stage}
          {!inTheatre && !profileLogin && stream && (
            <StageVods login={stream.channel.login} exclude={stream.video?.id} onPick={(id) => void start(`videos/${id}`)} />
          )}
        </div>
      ) : stage}

      <ChatPane
        paneRef={chatPaneRef}
        overlay={chatOverlay.showing ? {
          awake: desktop && !fullscreenControlsHidden,
          touch: !desktop,
          onClose: desktop ? chatOverlay.toggle : layout.toggleChatPanel
        } : null}
        menu={null}
        logRef={logRef}
        state={chatState}
        channel={channel}
        collapsed={layout.chatFolded && !chatOverlay.showing}
        onToggleCollapsed={layout.toggleChatPanel}
        showJump={showJump}
        onJump={() => listRef.current?.jumpToLatest()}
        closed={chatClosed}
        onConnect={openChat}
        vod={phase.kind === 'playing' && phase.stream.kind === 'vod'}
        vodState={vodChatState}
        signedIn={signedIn}
        // The phone cannot sign in yet, so it does not offer to. Nor does
        // fullscreen: the sign-in sheet would open behind the picture.
        showSignIn={desktop && account.showSignIn && !chatOverlay.showing}
        canSend={canSend}
        onSend={(text) => chatRef.current?.say(text) ?? false}
        onSignIn={account.openSheet}
      />

      {account.sheetOpen && account.auth && (
        <SignIn
          status={account.auth}
          onClose={account.closeSheet}
          onSetClientId={(value) => void window.slipstream.auth.setClientId(value).then(setAuth)}
          onBegin={() => void window.slipstream.auth.begin().then(setAuth)}
          onCancel={() => void window.slipstream.auth.cancel().then(setAuth)}
          onSignOut={() => void window.slipstream.auth.signOut().then(setAuth)}
          onHide={account.hide}
        />
      )}
    </div>
  )
}
