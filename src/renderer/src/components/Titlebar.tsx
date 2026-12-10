import type { ReactNode, RefObject } from 'react'
import { SearchForm } from './SearchForm'
import { WindowControls } from './WindowControls'
import { MoreAppsButton } from './MoreApps'
import { ChatBubble, Heart, Rail } from './Icons'
import { HELP_ME_URL, openLink } from '../onboarding/links'

interface Props {
  /** The phone app's back button; leaving stops the stream first. */
  onBack?: () => void
  inputRef: RefObject<HTMLInputElement | null>
  search: string
  onSearch: (value: string) => void
  onSubmit: (raw: string) => void
  /** Desktop with tabs: the panel toggles and the menu sit on the right. */
  tabbed: boolean
  railShown: boolean
  onRail: () => void
  chatShown: boolean
  onChat: () => void
  menu: ReactNode
}

/** The wordmark, the search box and the window's own buttons. */
export function Titlebar(props: Props): React.JSX.Element {
  return (
    <header className="titlebar">
      {props.onBack && <button className="mobile-back" aria-label="Back to home" onClick={props.onBack}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h14" /></svg>
      </button>}
      <div className="wordmark">
        <span className="dot" />
        Slipstream
      </div>

      <SearchForm inputRef={props.inputRef} value={props.search} onChange={props.onSearch} onSubmit={props.onSubmit} />

      {props.tabbed ? (
        // Chrome-style: the panel toggles, then the menu. Favouriting lives in
        // the channel info under (or, in theatre, over) the picture.
        <div className="toolbar-actions">
          <MoreAppsButton />
          <button className={`toolbar-btn ${props.railShown ? 'is-on' : ''}`} onClick={props.onRail}
            title={`${props.railShown ? 'Hide' : 'Show'} favourites  (B)`} aria-label="Show favourites" aria-pressed={props.railShown}>
            <Rail size={18} />
          </button>
          <button className={`toolbar-btn ${props.chatShown ? 'is-on' : ''}`} onClick={props.onChat}
            title={`${props.chatShown ? 'Collapse' : 'Expand'} chat`} aria-label="Show chat" aria-pressed={props.chatShown}>
            <ChatBubble size={18} />
          </button>
          <button className="toolbar-btn toolbar-help" onClick={() => openLink(HELP_ME_URL)}
            title="Help me, on Peter’s Cave" aria-label="Help me, on Peter’s Cave">
            <Heart size={18} />
          </button>
          {props.menu}
        </div>
      ) : <WindowControls />}
    </header>
  )
}
