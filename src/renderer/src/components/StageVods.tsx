import { useEffect, useState } from 'react'
import type { VodSummary } from '@shared/types'
import { ago, length } from './VodList'

/*
 * The channel's three latest past broadcasts, under the player card while a
 * stream plays. The player never shrinks for them: they are a scroll away in
 * .stage-scroll, with the heading showing below the card if there is room
 * (09-stream-info.css).
 */

interface Props {
  login: string
  /** The broadcast being watched, if it is one: not offered again. */
  exclude?: string
  onPick: (id: string) => void
}

const SHOWN = 3

export function StageVods({ login, exclude, onPick }: Props): React.JSX.Element | null {
  const [rows, setRows] = useState<VodSummary[]>([])

  useEffect(() => {
    let live = true
    setRows([])
    window.slipstream?.vods?.(login)
      .then((all) => live && setRows(all.filter((v) => v.kind === 'archive')))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [login])

  const shown = rows.filter((v) => v.id !== exclude).slice(0, SHOWN)
  if (!shown.length) return null

  return (
    <section className="stage-vods" aria-label="Past broadcasts">
      <h2 className="stage-vods-head">Past broadcasts</h2>
      <div className="stage-vods-row">
        {shown.map((v) => (
          <button key={v.id} className="stage-vod" onClick={() => onPick(v.id)} disabled={v.restricted}
            title={v.restricted ? `${v.title} - subscribers only` : v.title}>
            <span className="stage-vod-thumb">
              {/* Twitch has no picture for a broadcast still being recorded. */}
              <span className="stage-vod-fallback" aria-hidden="true">▶</span>
              {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
              <span className="stage-vod-len">{length(v.length)}</span>
            </span>
            <span className="stage-vod-text">
              <span className="stage-vod-title">{v.title || 'Untitled broadcast'}</span>
              <span className="stage-vod-meta">{v.restricted ? 'Subscribers only' : [v.game, ago(v.createdAt)].filter(Boolean).join(' · ')}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
