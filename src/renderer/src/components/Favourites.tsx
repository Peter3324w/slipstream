import { useState } from 'react'
import type { ChannelSummary } from '@shared/types'
import { parseChannelInput } from '@shared/channel'
import { ChevronLeft, ChevronRight } from './Icons'

interface Props {
  channels: ChannelSummary[]
  current: string | null
  onPick: (login: string) => void
  /** Ctrl+click or middle-click: open in a new tab, like a browser link. */
  onPickNewTab?: (login: string) => void
  onRemove: (login: string) => void
  onAdd: (login: string) => void
  /** Collapsed keeps the list on screen as avatars and status dots only. */
  collapsed: boolean
  onToggleCollapsed: () => void
  /** Live channels the signed-in account follows (main/auth.ts followedLive). */
  following?: ChannelSummary[]
}

type Status = 'live' | 'offline' | 'missing' | 'unknown'

function status(c: ChannelSummary): Status {
  if (c.live) return 'live'
  if (c.exists === null) return 'unknown'
  return c.exists ? 'offline' : 'missing'
}

const STATUS_LABEL: Record<Status, string> = {
  live: 'Live',
  offline: 'Offline',
  missing: 'No such channel',
  unknown: 'Checking...'
}

function tooltip(c: ChannelSummary, collapsed: boolean): string {
  const s = status(c)
  const head = collapsed ? `${c.display} - ` : ''
  if (s === 'live') return `${head}Live${c.game ? `: ${c.game}` : ''}${c.title ? `\n${c.title}` : ''}`
  return `${head}${STATUS_LABEL[s]}`
}

function viewers(n: number | null): string {
  if (n === null) return ''
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`
  return `${(n / 1_000_000).toFixed(1)}M`
}

/**
 * Live first, by audience; everyone else alphabetically underneath. A list that
 * keeps its stored order buries the one fact you opened it for.
 */
function order(channels: ChannelSummary[]): ChannelSummary[] {
  return channels.slice().sort((a, b) => {
    if (a.live !== b.live) return a.live ? -1 : 1
    if (a.live && b.live) return (b.viewers ?? 0) - (a.viewers ?? 0)
    return a.display.localeCompare(b.display)
  })
}

interface RowProps extends Pick<Props, 'current' | 'collapsed' | 'onPick' | 'onPickNewTab'> {
  c: ChannelSummary
  /** The button at the row's end: remove (a favourite) or add (a followed channel). */
  action: React.ReactNode
}

function Row({ c, action, ...props }: RowProps): React.JSX.Element {
  return (
    <div
      className={`rail-item is-${status(c)} ${c.login === props.current ? 'is-current' : ''}`}
      onClick={(e) => {
        if ((e.ctrlKey || e.metaKey) && props.onPickNewTab) props.onPickNewTab(c.login)
        else props.onPick(c.login)
      }}
      onAuxClick={(e) => {
        if (e.button === 1 && props.onPickNewTab) {
          e.preventDefault()
          props.onPickNewTab(c.login)
        }
      }}
      role="button"
      title={tooltip(c, props.collapsed)}
    >
      {/* Avatars are not lazy: this list is short and always on screen, so
          deferring only delays them. Lazy loading earns its keep in chat,
          where hundreds of emotes scroll past. */}
      <span className="rail-avatar-wrap">
        {c.avatar ? (
          <img className="rail-avatar" src={c.avatar} alt="" decoding="async" />
        ) : (
          <span className="rail-avatar rail-avatar-blank">
            {c.display.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="rail-status" />
      </span>

      {!props.collapsed && (
        <span className="rail-text">
          <span className="rail-name">{c.display}</span>
          <span className="rail-sub">
            {c.live ? (c.game ?? 'Live') : STATUS_LABEL[status(c)]}
          </span>
        </span>
      )}

      {!props.collapsed && c.live && (
        <span className="rail-viewers">{viewers(c.viewers)}</span>
      )}

      {!props.collapsed && action}
    </div>
  )
}

export function Favourites(props: Props): React.JSX.Element {
  const [adding, setAdding] = useState('')
  const sorted = order(props.channels)
  const liveCount = sorted.filter((c) => c.live).length
  // Followed and live, minus the ones already in favourites; Twitch's order
  // is by audience already.
  const mine = new Set(props.channels.map((c) => c.login))
  const following = (props.following ?? []).filter((c) => c.live && !mine.has(c.login))

  return (
    <nav className="rail glass-panel">
      <div className="rail-head">
        {!props.collapsed && <span>Favourites</span>}
        {!props.collapsed && props.channels.length > 0 && (
          <span className="rail-count" title={`${liveCount} of ${props.channels.length} live`}>
            {liveCount}/{props.channels.length}
          </span>
        )}
        <button
          className="panel-toggle"
          onClick={props.onToggleCollapsed}
          title={props.collapsed ? 'Expand favourites' : 'Collapse favourites'}
        >
          {props.collapsed ? <ChevronRight /> : <ChevronLeft />}
        </button>
      </div>

      <div className="rail-list">
        {sorted.map((c) => (
          <Row key={c.login} c={c} current={props.current} collapsed={props.collapsed}
            onPick={props.onPick} onPickNewTab={props.onPickNewTab}
            action={
              <button className="rail-remove" title="Remove" onClick={(e) => {
                e.stopPropagation()
                props.onRemove(c.login)
              }}>
                &times;
              </button>
            } />
        ))}

        {props.channels.length === 0 && !props.collapsed && (
          <p className="rail-empty">
            Nothing here yet. Add a channel below, or star the one you are watching.
          </p>
        )}

        {following.length > 0 && (
          <>
            <div className="rail-section" role="heading" aria-level={3}>
              {!props.collapsed && <span>Following</span>}
              {!props.collapsed && <span className="rail-count" title={`${following.length} followed channels live`}>{following.length} live</span>}
            </div>
            {following.map((c) => (
              <Row key={c.login} c={c} current={props.current} collapsed={props.collapsed}
                onPick={props.onPick} onPickNewTab={props.onPickNewTab}
                action={
                  <button className="rail-remove rail-keep" title="Add to favourites" aria-label={`Add ${c.display} to favourites`}
                    onClick={(e) => {
                      e.stopPropagation()
                      props.onAdd(c.login)
                    }}>
                    +
                  </button>
                } />
            ))}
          </>
        )}
      </div>

      {!props.collapsed && (
        <form
          className="rail-add"
          onSubmit={(e) => {
            e.preventDefault()
            if (!parseChannelInput(adding)) return
            props.onAdd(adding)
            setAdding('')
          }}
        >
          <input
            className="rail-input"
            placeholder="Add a channel"
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
        </form>
      )}
    </nav>
  )
}
