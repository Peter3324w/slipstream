import { useEffect, useState, type RefObject } from 'react'
import type { VodSummary } from '@shared/types'
import { ago, length } from './VodList'

/*
 * The channel's three latest past broadcasts, in the space under the player
 * card while a stream plays. The card keeps the video's shape, so on most
 * windows there is room below it; where there is not (a tall, narrow window),
 * the row is left out rather than cut off.
 */

interface Props {
  login: string
  /** The broadcast being watched, if it is one: not offered again. */
  exclude?: string
  stageRef: RefObject<HTMLElement | null>
  onPick: (id: string) => void
}

/** Heading, one row of cards, and the gap above them. */
const NEEDED_PX = 120
const SHOWN = 3

export function StageVods({ login, exclude, stageRef, onPick }: Props): React.JSX.Element | null {
  const [rows, setRows] = useState<VodSummary[]>([])
  const [stageHeight, setStageHeight] = useState(0)
  const [room, setRoom] = useState(0)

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

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const measure = (): void => {
      setStageHeight(stage.offsetHeight)
      setRoom(window.innerHeight - stage.getBoundingClientRect().bottom)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [stageRef])

  const shown = rows.filter((v) => v.id !== exclude).slice(0, SHOWN)
  if (!shown.length || room < NEEDED_PX) return null

  return (
    <section className="stage-vods" style={{ '--stage-h': `${stageHeight}px` } as React.CSSProperties} aria-label="Past broadcasts">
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
