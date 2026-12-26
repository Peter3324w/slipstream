import { useEffect, useState, type RefObject } from 'react'
import type { VodSummary } from '@shared/types'
import { ago, length } from './VodList'

/*
 * The channel's three latest past broadcasts, under the player card while a
 * stream plays. They used to appear only in whatever height the card left
 * over, so a wide player (chat or rail folded) that filled the window hid
 * them. Now the stage makes room: onShown tells App, which adds .has-vods to
 * the stage and the card shrinks by the row's height (09-stream-info.css).
 */

interface Props {
  login: string
  /** The broadcast being watched, if it is one: not offered again. */
  exclude?: string
  stageRef: RefObject<HTMLElement | null>
  onPick: (id: string) => void
  /** Whether the row is on screen, so the stage can leave room for it. */
  onShown: (shown: boolean) => void
}

const SHOWN = 3

export function StageVods({ login, exclude, stageRef, onPick, onShown }: Props): React.JSX.Element | null {
  const [rows, setRows] = useState<VodSummary[]>([])
  const [stageHeight, setStageHeight] = useState(0)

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
    const measure = (): void => setStageHeight(stage.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [stageRef])

  const shown = rows.filter((v) => v.id !== exclude).slice(0, SHOWN)
  const visible = shown.length > 0
  useEffect(() => {
    onShown(visible)
  }, [visible, onShown])
  useEffect(() => () => onShown(false), [onShown])
  if (!visible) return null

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
