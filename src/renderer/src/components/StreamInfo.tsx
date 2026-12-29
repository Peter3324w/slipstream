import { useEffect, useState } from 'react'
import type { ChannelSummary, ResolvedStream } from '@shared/types'
import { Heart, Viewers } from './Icons'

/*
 * Who is on screen and what they are doing. Two shapes from one source:
 * - "bar": the strip under the player in the default layout (picture with a
 *   LIVE badge, name, title, game, viewers, how long it has been live, and a
 *   favourite button);
 * - "card": the compact overlay at the top of the picture in theatre mode
 *   ("Playing <game> for <n> viewers"), shown with the controls on hover.
 *
 * The resolve only carries name, title and game, so the picture, viewers and
 * start time come from the same lookup the favourites use, refreshed each
 * minute while the stream is on screen.
 */

const POLL_MS = 60_000

interface Props {
  stream: ResolvedStream
  variant: 'bar' | 'card'
  favourite: boolean
  onFavourite: () => void
  /** Open the channel's page: its past broadcasts, and a way back to the live. */
  onProfile: (login: string) => void
}

// Shared by every StreamInfo, so switching between the bar and the theatre
// card (a remount) or opening the same channel in two tabs reuses the last
// answer instead of asking Twitch again and flashing a blank picture.
const cache = new Map<string, { summary: ChannelSummary; at: number }>()

export function useSummary(login: string): ChannelSummary | null {
  const [summary, setSummary] = useState<ChannelSummary | null>(() => cache.get(login)?.summary ?? null)
  useEffect(() => {
    let active = true
    setSummary(cache.get(login)?.summary ?? null)
    const load = (): void => {
      const hit = cache.get(login)
      if (hit && Date.now() - hit.at < POLL_MS - 1000) { setSummary(hit.summary); return }
      if (typeof window.slipstream?.favourites?.summaries !== 'function') return
      void window.slipstream.favourites.summaries([login]).then((rows) => {
        if (!rows[0]?.exists) return
        cache.set(login, { summary: rows[0], at: Date.now() })
        if (active) setSummary(rows[0])
      }).catch(() => undefined)
    }
    load()
    const id = setInterval(load, POLL_MS)
    return () => { active = false; clearInterval(id) }
  }, [login])
  return summary
}

/** 3:32:11 since the stream went live, ticking each second. */
export function Uptime({ since }: { since: number }): React.JSX.Element {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const total = Math.max(0, Math.floor((now - since) / 1000))
  const h = Math.floor(total / 3600)
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const s = String(total % 60).padStart(2, '0')
  return <span className="stream-uptime" title="Live for">{h}:{m}:{s}</span>
}

const count = (n: number): string => n.toLocaleString('en-US')

export function recorded(at: number | null | undefined): string {
  if (!at) return 'Past broadcast'
  const days = Math.floor((Date.now() - at) / 86_400_000)
  if (days <= 0) return 'Recorded today'
  return `Recorded ${days} day${days === 1 ? '' : 's'} ago`
}

export function StreamInfo({ stream, variant, favourite, onFavourite, onProfile }: Props): React.JSX.Element {
  const summary = useSummary(stream.channel.login)
  const live = stream.kind === 'live'
  const name = stream.channel.author
  const title = stream.channel.title || summary?.title || ''
  const game = stream.channel.category || summary?.game || ''
  const viewers = live ? summary?.viewers ?? null : null

  const { login } = stream.channel
  // Without a login (a VOD whose lookup failed) there is no page to open.
  const link = {
    disabled: !login,
    onClick: () => onProfile(login),
    title: login ? `See ${name}'s channel and past broadcasts` : undefined
  }

  // Out of the tab order: the name beside it is the same link.
  const picture = (
    <button className="stream-avatar-wrap" {...link} tabIndex={-1} aria-hidden="true">
      {summary?.avatar ? (
        <img className="stream-avatar" src={summary.avatar} alt="" decoding="async" />
      ) : (
        <span className="stream-avatar stream-avatar-blank">{name.charAt(0).toUpperCase()}</span>
      )}
      {variant === 'bar' && <span className={`stream-badge ${live ? '' : 'is-vod'}`}>{live ? 'LIVE' : 'VOD'}</span>}
    </button>
  )

  const nameLink = <button className="stream-name" {...link}>{name}</button>

  const heart = (
    <button className={`stream-fav ${favourite ? 'is-on' : ''}`} onClick={onFavourite}
      title={favourite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={favourite}
      aria-label={favourite ? 'Remove from favourites' : 'Add to favourites'}>
      <Heart size={16} filled={favourite} />
    </button>
  )

  if (variant === 'card') {
    return (
      <div className="stream-card">
        {picture}
        <div className="stream-text">
          {nameLink}
          {title && <div className="stream-title" title={title}>{title}</div>}
          <div className="stream-sub">
            {live
              ? <>{game ? <>Playing <b>{game}</b></> : 'Live'}{viewers !== null && <> for <b>{count(viewers)}</b> viewers</>}</>
              : <>{recorded(stream.video?.recordedAt)}{game && <> · {game}</>}</>}
          </div>
        </div>
        {heart}
      </div>
    )
  }

  return (
    <div className="stream-bar">
      {picture}
      <div className="stream-text">
        {nameLink}
        {title && <div className="stream-title" title={title}>{title}</div>}
        {game && <div className="stream-game">{game}</div>}
      </div>
      <div className="stream-side">
        {heart}
        <div className="stream-stats">
          {live ? (
            <>
              {viewers !== null && <span className="stream-viewers" title="Viewers"><Viewers size={14} />{count(viewers)}</span>}
              {summary?.startedAt ? <Uptime since={summary.startedAt} /> : null}
            </>
          ) : (
            <span className="stream-uptime">{recorded(stream.video?.recordedAt)}</span>
          )}
        </div>
      </div>
    </div>
  )
}
