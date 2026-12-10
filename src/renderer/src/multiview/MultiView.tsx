import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { parseWatchInput } from '@shared/channel'
import type { TabInfo } from '../App'
import { Favourites } from '../components/Favourites'
import { SearchForm } from '../components/SearchForm'
import { WindowControls } from '../components/WindowControls'
import { MoreAppsButton } from '../components/MoreApps'
import { Heart, Rail } from '../components/Icons'
import { HELP_ME_URL, openLink } from '../onboarding/links'
import { readFlag, writeFlag } from '../lib/appHelpers'
import { RAIL_COLLAPSED_KEY, RAIL_KEY } from '../lib/layout'
import { useFavourites } from '../lib/useFavourites'
import { useFollowing } from '../lib/useFollowing'
import { useSyncedState } from '../lib/useSyncedState'
import { MultiTile, type TileState } from './MultiTile'

/*
 * A tab that splits the player into up to nine streams, live or past
 * broadcasts. Channels are added from the favourites column (a click adds
 * instead of switching) or the search box, which also takes video links.
 * Any tiles can play sound, each at its own volume; the first starts with
 * sound and the rest start quiet. Double-click a tile for fullscreen.
 */

export const MAX_TILES = 9

interface Tile {
  /** Stable per tile, so React keeps its player when others come and go. */
  id: string
  /** A channel login or "videos/<id>": what the tile resolves. */
  target: string
}

interface Sound {
  on: boolean
  volume: number
}

interface Props {
  /** The tab's id; each tile's slot in main is derived from it. */
  slot: string
  tabBar: ReactNode
  tabMuted: boolean
  /** In front: the window title is this tab's. */
  active: boolean
  onInfo: (info: TabInfo) => void
  onOpenInNewTab: (login: string) => void
}

/** 1, 2 side by side, 2x2, 3x2, 3x3. */
function gridFor(count: number): { columns: number; rows: number } {
  const columns = count <= 1 ? 1 : count <= 4 ? 2 : 3
  return { columns, rows: Math.max(1, Math.ceil(count / columns)) }
}

let tileCounter = 0

export function MultiView({ slot, tabBar, tabMuted, active, onInfo, onOpenInNewTab }: Props): React.JSX.Element {
  const [tiles, setTiles] = useState<Tile[]>([])
  const [sound, setSound] = useState<Record<string, Sound>>({})
  const [states, setStates] = useState<Record<string, TileState>>({})
  const [input, setInput] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { favourites, rows, mutateFavourites } = useFavourites()
  const following = useFollowing()
  const [railVisible, setRailVisible] = useSyncedState(RAIL_KEY, () => localStorage.getItem(RAIL_KEY) !== '0')
  const [railCollapsed, setRailCollapsed] = useSyncedState(RAIL_COLLAPSED_KEY, () => readFlag(RAIL_COLLAPSED_KEY))
  const startVolume = Number(localStorage.getItem('slipstream.volume') ?? 0.6)

  // Read by add/remove, which the favourites column holds on to.
  const tilesRef = useRef(tiles)
  const onInfoRef = useRef(onInfo)
  useEffect(() => {
    tilesRef.current = tiles
    onInfoRef.current = onInfo
  }, [tiles, onInfo])

  const add = useCallback((raw: string): void => {
    const target = parseWatchInput(raw)
    if (!target) { setNotice('That does not look like a channel name.'); return }
    const key = target.kind === 'vod' ? `videos/${target.id}` : target.login
    const list = tilesRef.current
    if (list.some((t) => t.target === key)) { setNotice(target.kind === 'vod' ? 'That video is already here.' : `${key} is already here.`); return }
    if (list.length >= MAX_TILES) { setNotice(`Multi-view holds up to ${MAX_TILES} streams. Remove one first.`); return }
    const tile = { id: `${slot}-v${++tileCounter}`, target: key }
    const next = [...list, tile]
    tilesRef.current = next
    setTiles(next)
    setNotice(null)
    setInput('')
    // The first stream gets the sound; later ones start quiet.
    setSound((all) => ({ ...all, [tile.id]: { on: !Object.values(all).some((s) => s.on), volume: startVolume } }))
  }, [slot, startVolume])

  const remove = (id: string): void => {
    const rest = tilesRef.current.filter((t) => t.id !== id)
    tilesRef.current = rest
    setTiles(rest)
    setSound((all) => {
      const { [id]: gone, ...others } = all
      // The only stream with sound went: hand it to the first one left.
      if (gone?.on && rest[0] && !Object.values(others).some((s) => s.on)) others[rest[0].id] = { ...others[rest[0].id], on: true }
      return others
    })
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
      state: values.includes('live') ? 'live' : values.includes('vod') ? 'vod' : values.includes('loading') ? 'loading' : 'idle',
      avatar: null,
      multi: true
    })
  }, [tiles.length, states])

  useEffect(() => {
    if (active) document.title = tiles.length ? `Multi-view (${tiles.length}) - Slipstream` : 'Multi-view - Slipstream'
  }, [active, tiles.length])

  const toggleRail = (): void => setRailVisible((visible) => {
    localStorage.setItem(RAIL_KEY, visible ? '0' : '1')
    return !visible
  })

  const { columns, rows: gridRows } = gridFor(tiles.length)
  const here = new Set(tiles.map((t) => t.target))
  const avatarOf = (login: string): string | null => rows.find((r) => r.login === login)?.avatar ?? null
  const liveToAdd = rows.filter((r) => r.live && !here.has(r.login))

  return (
    <div className={`app has-tabs is-multi chat-hidden ${railVisible ? '' : 'rail-hidden'} ${railCollapsed ? 'rail-collapsed' : ''}`}>
      <header className="titlebar">
        <div className="wordmark">
          <span className="dot" />
          Slipstream
        </div>
        <SearchForm inputRef={inputRef} value={input} onChange={setInput} onSubmit={add}
          placeholder={`Add a channel or video link (${tiles.length}/${MAX_TILES})`} label="Add a channel to multi-view" />
        <div className="toolbar-actions">
          <MoreAppsButton />
          <button className={`toolbar-btn ${railVisible ? 'is-on' : ''}`} onClick={toggleRail}
            title={`${railVisible ? 'Hide' : 'Show'} favourites`} aria-label="Show favourites" aria-pressed={railVisible}>
            <Rail size={18} />
          </button>
          <button className="toolbar-btn toolbar-help" onClick={() => openLink(HELP_ME_URL)}
            title="Help me, on Peter’s Cave" aria-label="Help me, on Peter’s Cave">
            <Heart size={18} />
          </button>
        </div>
      </header>

      <div className="tab-row">
        {tabBar}
        <WindowControls />
      </div>

      <Favourites
        channels={rows}
        following={following}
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
          <div className="multi-grid" style={{ '--cols': columns, '--rows': gridRows } as React.CSSProperties}>
            {tiles.map((tile) => (
              <MultiTile
                key={tile.id}
                target={tile.target}
                slot={tile.id}
                sound={sound[tile.id]?.on ?? false}
                volume={sound[tile.id]?.volume ?? startVolume}
                tabMuted={tabMuted}
                avatar={avatarOf}
                onSound={() => setSound((all) => {
                  const now = all[tile.id] ?? { on: false, volume: startVolume }
                  // Unmuting at zero would stay silent; bring it back to a hearable level.
                  return { ...all, [tile.id]: { on: !now.on || now.volume === 0, volume: now.volume === 0 ? 0.5 : now.volume } }
                })}
                onVolume={(volume) => setSound((all) => ({ ...all, [tile.id]: { on: all[tile.id]?.on ?? false, volume } }))}
                onClose={() => remove(tile.id)}
                onState={(state) => setStates((all) => (all[tile.id] === state ? all : { ...all, [tile.id]: state }))}
              />
            ))}
          </div>
        ) : (
          <div className="multi-empty">
            <h2>Multi-view</h2>
            <p>Watch up to {MAX_TILES} streams side by side. Click a favourite on the left, or search above for a channel or paste a video link.</p>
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
