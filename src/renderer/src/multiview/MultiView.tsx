import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { parseWatchInput } from '@shared/channel'
import type { TabInfo } from '../App'
import { Favourites } from '../components/Favourites'
import { SearchForm } from '../components/SearchForm'
import { WindowControls } from '../components/WindowControls'
import { Rail } from '../components/Icons'
import { readFlag, writeFlag } from '../lib/appHelpers'
import { RAIL_COLLAPSED_KEY, RAIL_KEY } from '../lib/layout'
import { useFavourites } from '../lib/useFavourites'
import { useSyncedState } from '../lib/useSyncedState'
import { MultiTile, type TileState } from './MultiTile'

/*
 * A tab that splits the player into up to nine live streams. Channels are
 * added from the favourites column (a click adds instead of switching) or the
 * search box. One tile plays its sound at a time; click a tile to move it.
 * Double-click a tile for fullscreen.
 */

export const MAX_TILES = 9

interface Tile {
  /** Stable per tile, so React keeps its player when others come and go. */
  id: string
  login: string
}

interface Props {
  /** The tab's id; each tile's slot in main is derived from it. */
  slot: string
  tabBar: ReactNode
  tabMuted: boolean
  onInfo: (info: TabInfo) => void
  onOpenInNewTab: (login: string) => void
}

/** 1, 2 side by side, 2x2, 3x2, 3x3. */
function gridFor(count: number): { columns: number; rows: number } {
  const columns = count <= 1 ? 1 : count <= 4 ? 2 : 3
  return { columns, rows: Math.max(1, Math.ceil(count / columns)) }
}

let tileCounter = 0

export function MultiView({ slot, tabBar, tabMuted, onInfo, onOpenInNewTab }: Props): React.JSX.Element {
  const [tiles, setTiles] = useState<Tile[]>([])
  const [audioId, setAudioId] = useState<string | null>(null)
  const [states, setStates] = useState<Record<string, TileState>>({})
  const [input, setInput] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { favourites, rows, mutateFavourites } = useFavourites()
  const [railVisible, setRailVisible] = useSyncedState(RAIL_KEY, () => localStorage.getItem(RAIL_KEY) !== '0')
  const [railCollapsed, setRailCollapsed] = useSyncedState(RAIL_COLLAPSED_KEY, () => readFlag(RAIL_COLLAPSED_KEY))
  const [volume] = useState(() => Number(localStorage.getItem('slipstream.volume') ?? 0.6))

  // Read by add/remove, which the favourites column holds on to.
  const tilesRef = useRef(tiles)
  const audioRef = useRef(audioId)
  const onInfoRef = useRef(onInfo)
  useEffect(() => {
    tilesRef.current = tiles
    audioRef.current = audioId
    onInfoRef.current = onInfo
  }, [tiles, audioId, onInfo])

  const add = useCallback((raw: string): void => {
    const target = parseWatchInput(raw)
    if (!target) { setNotice('That does not look like a channel name.'); return }
    if (target.kind === 'vod') { setNotice('Multi-view plays live channels; open videos in a normal tab.'); return }
    const list = tilesRef.current
    if (list.some((t) => t.login === target.login)) { setNotice(`${target.login} is already here.`); return }
    if (list.length >= MAX_TILES) { setNotice(`Multi-view holds up to ${MAX_TILES} streams. Remove one first.`); return }
    const tile = { id: `${slot}-v${++tileCounter}`, login: target.login }
    const next = [...list, tile]
    tilesRef.current = next
    setTiles(next)
    setNotice(null)
    setInput('')
    // The first stream gets the sound; later ones start quiet.
    if (!audioRef.current) { audioRef.current = tile.id; setAudioId(tile.id) }
  }, [slot])

  const remove = (id: string): void => {
    const rest = tilesRef.current.filter((t) => t.id !== id)
    tilesRef.current = rest
    setTiles(rest)
    // Hand the sound to the first remaining stream rather than to nobody.
    if (audioRef.current === id) { audioRef.current = rest[0]?.id ?? null; setAudioId(audioRef.current) }
    setStates((all) => {
      const { [id]: _gone, ...others } = all
      return others
    })
  }

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(id)
  }, [notice])

  // The tab's label: how many streams, live once any of them plays.
  useEffect(() => {
    const values = Object.values(states)
    onInfoRef.current({
      label: tiles.length ? `Multi-view (${tiles.length})` : 'Multi-view',
      state: values.includes('live') ? 'live' : values.includes('loading') ? 'loading' : 'idle',
      avatar: null,
      multi: true
    })
  }, [tiles.length, states])

  const toggleRail = (): void => setRailVisible((visible) => {
    localStorage.setItem(RAIL_KEY, visible ? '0' : '1')
    return !visible
  })

  const { columns, rows: gridRows } = gridFor(tiles.length)
  const here = new Set(tiles.map((t) => t.login))
  const liveToAdd = rows.filter((r) => r.live && !here.has(r.login))

  return (
    <div className={`app has-tabs is-multi chat-hidden ${railVisible ? '' : 'rail-hidden'} ${railCollapsed ? 'rail-collapsed' : ''}`}>
      <header className="titlebar">
        <div className="wordmark">
          <span className="dot" />
          Slipstream
        </div>
        <SearchForm inputRef={inputRef} value={input} onChange={setInput} onSubmit={add}
          placeholder={`Add a channel (${tiles.length}/${MAX_TILES})`} label="Add a channel to multi-view" />
        <div className="toolbar-actions">
          <button className={`toolbar-btn ${railVisible ? 'is-on' : ''}`} onClick={toggleRail}
            title={`${railVisible ? 'Hide' : 'Show'} favourites`} aria-label="Show favourites" aria-pressed={railVisible}>
            <Rail size={18} />
          </button>
        </div>
      </header>

      <div className="tab-row">
        {tabBar}
        <WindowControls />
      </div>

      <Favourites
        channels={rows}
        current={null}
        collapsed={railCollapsed}
        onToggleCollapsed={() => setRailCollapsed((v) => {
          writeFlag(RAIL_COLLAPSED_KEY, !v)
          return !v
        })}
        onPick={add}
        onPickNewTab={onOpenInNewTab}
        onRemove={(login) => void mutateFavourites(window.slipstream.favourites.remove, login)}
        onAdd={(login) => void mutateFavourites(window.slipstream.favourites.add, login)}
      />

      <main className="stage multi-stage">
        {tiles.length ? (
          <div className="multi-grid" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${gridRows}, minmax(0, 1fr))` }}>
            {tiles.map((tile) => (
              <MultiTile
                key={tile.id}
                login={tile.login}
                slot={tile.id}
                audio={audioId === tile.id}
                tabMuted={tabMuted}
                volume={volume}
                avatar={rows.find((r) => r.login === tile.login)?.avatar ?? null}
                onAudio={() => setAudioId(tile.id)}
                onClose={() => remove(tile.id)}
                onState={(state) => setStates((all) => (all[tile.id] === state ? all : { ...all, [tile.id]: state }))}
              />
            ))}
          </div>
        ) : (
          <div className="multi-empty">
            <h2>Multi-view</h2>
            <p>Watch up to {MAX_TILES} live channels side by side. Click a favourite on the left or search above to add one.</p>
            {liveToAdd.length > 0 && (
              <div className="multi-picks">
                {liveToAdd.slice(0, 9).map((r) => (
                  <button key={r.login} className="multi-pick" onClick={() => add(r.login)} title={r.title ?? r.display}>
                    {r.avatar ? <img src={r.avatar} alt="" decoding="async" /> : <span className="multi-tile-initial">{r.display.charAt(0).toUpperCase()}</span>}
                    <span>{r.display}</span>
                  </button>
                ))}
              </div>
            )}
            {!liveToAdd.length && favourites.length > 0 && <p className="multi-muted">None of your favourites are live right now.</p>}
          </div>
        )}
        {notice && <div className="multi-notice" role="status">{notice}</div>}
      </main>
    </div>
  )
}
