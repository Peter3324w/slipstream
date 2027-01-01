import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { parseWatchInput } from '@shared/channel'
import App from '../renderer/src/App'
import { ChevronRight, Palette, Play, Star } from '../renderer/src/components/Icons'
import { ThemePicker } from '../renderer/src/components/ThemePicker'
import { ChannelProfile } from '../renderer/src/components/ChannelProfile'
import { useFavourites } from '../renderer/src/lib/useFavourites'
import { displayBridge } from '../renderer/src/player/display'
import { MobilePlayer } from './player/MobilePlayer'
import { PopupContext } from './player/popup'
import { canTurn, freeRotation, turnPhone } from './player/rotation'
import { useOrientation } from './useOrientation'

declare global {
  interface Window {
    /** Goes one step back. False when there was nowhere to go. */
    slipstreamBack?: () => boolean
  }
}

type Tab = 'home' | 'favourites' | 'appearance'
const SEARCH_USED_KEY = 'slipstream.mobileSearchUsed'

function SearchIcon(): React.JSX.Element {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" />
  </svg>
}

function HomeIcon(): React.JSX.Element {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="m3 10 9-7 9 7v11h-6v-7H9v7H3z" />
  </svg>
}

export function MobileApp(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('home')
  const [watch, setWatch] = useState<string | null>(null)
  /** Still watching, in the small floating window over the home screen. */
  const [popped, setPopped] = useState(false)
  const watchingFull = watch !== null && !popped
  const [profileLogin, setProfileLogin] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  // The player's own store, so a heart tapped in either place shows in both.
  const { favourites, setSavedFavourites } = useFavourites()
  const [headerSearch, setHeaderSearch] = useState(false)
  const [searchUsed, setSearchUsed] = useState(() => {
    try { return localStorage.getItem(SEARCH_USED_KEY) === '1' } catch { return false }
  })
  const search = useRef<HTMLInputElement>(null)
  const orientation = useOrientation()

  // Watching on its side takes the whole display. Upright, and everywhere else
  // in the app, the phone keeps its bars.
  const immersive = watchingFull && orientation === 'landscape'
  useEffect(() => {
    void displayBridge()?.setImmersive(immersive)
  }, [immersive])

  // Leaving the player also undoes a rotation asked for inside it.
  useEffect(() => {
    if (!watchingFull) freeRotation()
  }, [watchingFull])

  const popup = useMemo(() => ({
    popped, shrink: () => setPopped(true), expand: () => setPopped(false),
    // The stream carries on in the pop-up, over the channel's page.
    openChannel: (login: string) => { setProfileLogin(login); setTab('home'); setPopped(true) }
  }), [popped])
  const play = (target: string): void => { setWatch(target); setPopped(false) }

  // Android's Back button. MainActivity asks this first, and puts the app in the
  // background when there is nothing left here to go back from.
  useEffect(() => {
    window.slipstreamBack = () => {
      const sheet = document.querySelector<HTMLDialogElement>('dialog[open]')
      const holdMenu = document.querySelector('.stage-menu')
      if (sheet) sheet.close()
      // The same as tapping beside the press-and-hold menu.
      else if (holdMenu) holdMenu.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      // The player's own way back, whichever it is showing: the down arrow.
      else if (watchingFull) document.querySelector<HTMLButtonElement>('[data-back]')?.click()
      else if (tab !== 'home') setTab('home')
      else if (profileLogin) setProfileLogin(null)
      else return false
      return true
    }
    return () => { delete window.slipstreamBack }
  }, [watchingFull, tab, profileLogin])

  const focusSearch = (): void => {
    // Mount the input before focusing it, still within the user's tap so the
    // phone can open its keyboard.
    flushSync(() => { setTab('home'); setHeaderSearch(true) })
    search.current?.focus()
  }
  const open = (input: string): void => {
    const target = parseWatchInput(input)
    if (!target) {
      setError('Enter a Twitch channel name or a twitch.tv video link.')
      search.current?.focus()
      return
    }
    setError('')
    setQuery(input.trim())
    setSearchUsed(true)
    setHeaderSearch(true)
    try { localStorage.setItem(SEARCH_USED_KEY, '1') } catch { /* Keep the session state when storage is unavailable. */ }
    if (target.kind === 'vod') play(input.trim())
    else { setProfileLogin(target.login); setTab('home') }
  }

  const showIntroSearch = !searchUsed && favourites.length === 0 && !headerSearch
  const searchForm = (inHeader: boolean): React.JSX.Element => <form
    className={`mobile-search${inHeader ? ' mobile-header-search' : ''}`} role="search"
    onSubmit={(event) => { event.preventDefault(); open(query) }}>
    <input ref={search} value={query} onChange={(event) => { setQuery(event.target.value); setError('') }}
      placeholder="Search Twitch" aria-label="Channel name or Twitch video link" aria-describedby={error ? 'mobile-search-error' : undefined}
      aria-invalid={!!error} type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" spellCheck={false} />
    <button type="submit" aria-label="Search" disabled={!query.trim()}><SearchIcon /></button>
  </form>
  const favouriteChannels = <ul className="mobile-favourites">
    {favourites.map((login) => <li key={login}><button onClick={() => play(login)}>
      <span className="mobile-channel-avatar" aria-hidden="true">{login[0].toUpperCase()}</span>
      <span>{login}</span><ChevronRight size={18} />
    </button></li>)}
  </ul>

  const home = (
    <div className={`mobile-shell${profileLogin && tab === 'home' ? ' has-profile' : ''}${watch ? ' has-popup' : ''}`} data-orientation={orientation}>
      <header className="mobile-header">
        <div className="mobile-brand"><span className="mobile-brand-mark" aria-hidden="true"><Play size={17} /></span>Slipstream</div>
        {headerSearch && tab === 'home' ? searchForm(true) : <button className="mobile-icon-button" aria-label="Search for a stream" onClick={focusSearch}><SearchIcon /></button>}
      </header>

      <main className="mobile-content">
        {error && <p id="mobile-search-error" className="mobile-error" role="alert">{error}</p>}
        {tab === 'home' && <>
          {showIntroSearch && <section className="mobile-search-area" aria-label="Find a stream">
            <div className="mobile-hero-mark" aria-hidden="true"><Play size={32} /></div>
            {searchForm(false)}
          </section>}
          {profileLogin ? <ChannelProfile key={profileLogin} login={profileLogin}
            favourites={favourites} onFavouritesChange={setSavedFavourites}
            onWatchLive={() => play(profileLogin)} onPickVod={(id) => play(`videos/${id}`)} /> : favourites.length > 0 ? <section className="mobile-library">
              <h1>Favourites</h1>{favouriteChannels}
            </section> : <section className="mobile-get-started">
            <h1>{showIntroSearch ? 'Try searching to get started' : 'Find your next stream'}</h1>
            <p>{showIntroSearch ? 'Find a Twitch channel or paste a video link to start watching.' : 'Tap search in the top right to find a channel or open a Twitch video link.'}</p>
          </section>}
        </>}

        {tab === 'favourites' && <section className="mobile-library">
          <h1>Favourites</h1>
          {favourites.length ? favouriteChannels : <div className="mobile-empty">
            <span aria-hidden="true"><Star size={28} /></span>
            <h2>Your favourites belong here</h2>
            <p>Tap the heart on a channel while you watch it.</p>
            <button className="mobile-text-button" onClick={focusSearch}>Find a channel</button>
          </div>}
        </section>}

        {tab === 'appearance' && <section className="mobile-appearance">
          <h1>Appearance</h1>
          <p>Make Slipstream feel like yours.</p>
          <ThemePicker inline />
        </section>}
      </main>

      <nav className="mobile-navigation" aria-label="Main navigation">
        <button aria-current={tab === 'home' ? 'page' : undefined} onClick={() => setTab('home')}><HomeIcon /><span>Home</span></button>
        <button aria-current={tab === 'favourites' ? 'page' : undefined} onClick={() => setTab('favourites')}><Star size={22} /><span>Favourites</span></button>
        <button aria-current={tab === 'appearance' ? 'page' : undefined} onClick={() => setTab('appearance')}><Palette size={22} /><span>Appearance</span></button>
      </nav>
    </div>
  )

  const leave = (): void => {
    // From the pop-up, stay on whichever page is open behind it.
    if (!popped) setTab('home')
    setWatch(null)
    setPopped(false)
  }

  // Shrinking only restyles the player's box, so the video and chat carry on.
  return <>
    {!watchingFull && home}
    {watch && <div className="mobile-player" data-orientation={popped ? 'popup' : orientation}>
      <PopupContext value={popup}><App initialWatch={watch} overlay={MobilePlayer}
        phone={{ sideways: immersive, turnUpright: canTurn() ? () => void turnPhone('portrait') : undefined }} onHome={leave} /></PopupContext>
    </div>}
  </>
}
