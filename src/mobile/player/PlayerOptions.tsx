import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Close, Tick } from '../../renderer/src/components/Icons'
import type { PlayerView } from '../../renderer/src/player/playerView'

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: () => void }): React.JSX.Element {
  return <button className="mp-option" role="switch" aria-checked={on} onClick={onChange}>
    <span>{label}</span><span className="mp-switch" aria-hidden="true" />
  </button>
}

/** Quality and chat options: a sheet from the bottom, over everything. */
export function PlayerOptions({ view, onClose }: { view: PlayerView; onClose: () => void }): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  const active = view.levels.find((level) => level.index === view.activeLevel)
  const pick = (label: string | null): void => { view.onPickQuality(label); onClose() }
  const quality = (key: string, label: string, hint: string, chosen: boolean, value: string | null): React.JSX.Element =>
    <button key={key} className="mp-option" aria-pressed={chosen} onClick={() => pick(value)}>
      <span>{label}</span><small>{hint}</small>{chosen && <Tick size={18} />}
    </button>

  // In the body, because the stage is a CSS container and would trap the sheet.
  return createPortal(
    <dialog className="mp-sheet" ref={dialog} aria-label="Player options" onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) onClose() }}>
      <div className="mp-sheet-body">
        <div className="mp-sheet-head">
          <h2>Quality</h2>
          <button className="mp-button" aria-label="Close options" onClick={onClose}><Close size={20} /></button>
        </div>
        {quality('auto', 'Auto', active?.label ?? '', view.pinnedLabel === null, null)}
        {view.levels.toSorted((a, b) => b.bitrate - a.bitrate).map((level) => quality(
          String(level.index), level.label, `${(level.bitrate / 1_000_000).toFixed(1)} Mbps`,
          level.label === view.pinnedLabel, level.label
        ))}
        <h2>Chat</h2>
        {view.stream?.kind === 'live' && <Switch label="Sync chat to video" on={view.chatSync} onChange={view.onToggleSync} />}
        <Switch label="Show emotes" on={view.emotesOn} onChange={view.onToggleEmotes} />
        <Switch label="Chat connected" on={!view.chatClosed} onChange={view.onChatConnection} />
      </div>
    </dialog>,
    document.body
  )
}
