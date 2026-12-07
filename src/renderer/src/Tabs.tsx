import { useCallback, useEffect, useRef, useState } from 'react'
import App, { type TabInfo } from './App'
import { Grid, Plus, Volume, VolumeOff } from './components/Icons'
import { MultiView } from './multiview/MultiView'
import { Onboarding } from './onboarding/Onboarding'

/*
 * Browser-style tabs on the desktop. Each tab is a whole player (video, chat,
 * its own stream in main) kept mounted while hidden, so a tab in the
 * background keeps playing, sound included (each tab has a speaker button to
 * mute it), and switching back is instant.
 * The panel layout and the favourites are shared by all tabs.
 */

interface Tab {
  id: string
  /** A channel to open as soon as the tab mounts (Ctrl+click on a favourite). */
  initial?: string
  /** A multi-view tab: a grid of up to nine live streams. */
  multi?: boolean
}

// Random rather than counted, so ids stay unique even if this module reloads
// while tabs are open (live reload in dev).
const newTab = (initial?: string, multi = false): Tab => ({ id: `tab-${crypto.randomUUID().slice(0, 13)}`, initial, multi })

const STATE_LABEL: Record<TabInfo['state'], string> = {
  idle: '',
  loading: 'Loading',
  live: 'Live',
  vod: 'Past broadcast',
  error: 'Could not play'
}

/**
 * The tab's icon, like a browser favicon: the channel picture (or its initial),
 * a spinning ring while loading, and a red dot in the corner when it is live.
 */
function TabIcon({ info }: { info: TabInfo }): React.JSX.Element | null {
  if (info.multi) return <span className="tab-icon tab-grid" aria-hidden="true"><Grid size={16} />{info.state === 'live' && <span className="tab-dot" />}</span>
  if (info.state === 'idle') return null
  if (info.state === 'loading') return <span className="tab-icon tab-spinner" aria-hidden="true" />
  return (
    <span className="tab-icon" aria-hidden="true">
      {info.avatar ? (
        <img src={info.avatar} alt="" decoding="async" />
      ) : (
        <span className="tab-initial">{info.label.charAt(0).toUpperCase()}</span>
      )}
      {info.state === 'live' && <span className="tab-dot" />}
    </span>
  )
}

export function Tabs(): React.JSX.Element {
  const [tabs, setTabs] = useState<Tab[]>(() => [newTab()])
  const [activeId, setActiveId] = useState(() => tabs[0].id)
  const [info, setInfo] = useState<Record<string, TabInfo>>({})
  /** Tabs muted from their speaker button. */
  const [muted, setMuted] = useState<Record<string, boolean>>({})
  // Read by the key handler and close(), which are bound once.
  const tabsRef = useRef(tabs)
  const activeRef = useRef(activeId)
  useEffect(() => {
    tabsRef.current = tabs
    activeRef.current = activeId
  }, [tabs, activeId])

  /** Opens a tab. A channel opened from a favourite stays in the background. */
  const open = useCallback((initial?: string, multi = false): void => {
    const tab = newTab(initial, multi)
    setTabs((list) => {
      const at = list.findIndex((t) => t.id === activeRef.current)
      const next = [...list]
      next.splice(at + 1, 0, tab)
      return next
    })
    if (!initial) setActiveId(tab.id)
  }, [])

  const close = useCallback((id: string): void => {
    const list = tabsRef.current
    const at = list.findIndex((t) => t.id === id)
    if (at < 0) return
    // Unmounting stops the tab's video and chat; this hands back what main
    // kept for it (a VOD's access, a pause recording).
    if (typeof window.slipstream?.release === 'function') void window.slipstream.release(id).catch(() => undefined)
    const rest = list.filter((t) => t.id !== id)
    setInfo((all) => {
      const { [id]: _closed, ...others } = all
      return others
    })
    setMuted((all) => {
      const { [id]: _closed, ...others } = all
      return others
    })
    if (!rest.length) {
      // The last tab never closes the window; it is replaced by an empty one.
      const fresh = newTab()
      setTabs([fresh])
      setActiveId(fresh.id)
      return
    }
    setTabs(rest)
    if (id === activeRef.current) setActiveId(rest[Math.min(at, rest.length - 1)].id)
  }, [])

  // Ctrl+T new tab, Ctrl+W close, Ctrl+Tab / Ctrl+Shift+Tab cycle, Ctrl+1-9 jump
  // (9 is the last tab), the same keys as a browser.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!e.ctrlKey || e.altKey) return
      const list = tabsRef.current
      const at = list.findIndex((t) => t.id === activeRef.current)
      const key = e.key.toLowerCase()
      if (key === 't' && !e.shiftKey) open()
      else if (key === 'w' && !e.shiftKey) close(activeRef.current)
      else if (key === 'm' && e.shiftKey) open(undefined, true)
      else if (key === 'tab') setActiveId(list[(at + (e.shiftKey ? -1 : 1) + list.length) % list.length].id)
      else if (/^[1-9]$/.test(key) && !e.shiftKey) setActiveId((key === '9' ? list[list.length - 1] : (list[Number(key) - 1] ?? list[list.length - 1])).id)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  const bar = (
    <div className="tab-strip" role="tablist" aria-label="Tabs">
      {tabs.map((tab) => {
        const tabInfo: TabInfo = info[tab.id] ?? (tab.multi
          ? { label: 'Multi-view', state: 'idle', avatar: null, multi: true }
          : { label: tab.initial ?? 'New tab', state: tab.initial ? 'loading' : 'idle', avatar: null })
        const state = STATE_LABEL[tabInfo.state]
        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={tab.id === activeId}
            className={`tab is-${tabInfo.state} ${tab.id === activeId ? 'is-active' : ''}`}
            title={state ? `${tabInfo.label} - ${state}` : tabInfo.label}
            onClick={() => setActiveId(tab.id)}
            onAuxClick={(e) => {
              if (e.button === 1) close(tab.id)
            }}
          >
            <TabIcon info={tabInfo} />
            <span className="tab-label">{tabInfo.label}</span>
            {(tabInfo.state === 'live' || tabInfo.state === 'vod') && (
              <button
                className={`tab-audio ${muted[tab.id] ? 'is-muted' : ''}`}
                aria-label={muted[tab.id] ? `Unmute ${tabInfo.label}` : `Mute ${tabInfo.label}`}
                aria-pressed={!!muted[tab.id]}
                title={muted[tab.id] ? 'Unmute this tab' : 'Mute this tab'}
                onClick={(e) => {
                  e.stopPropagation()
                  setMuted((all) => ({ ...all, [tab.id]: !all[tab.id] }))
                }}
              >
                {muted[tab.id] ? <VolumeOff size={14} /> : <Volume size={14} />}
              </button>
            )}
            <button
              className="tab-close"
              aria-label={`Close ${tabInfo.label}`}
              title="Close tab  (Ctrl+W)"
              onClick={(e) => {
                e.stopPropagation()
                close(tab.id)
              }}
            >
              &times;
            </button>
          </div>
        )
      })}
      <button className="tab-new" onClick={() => open()} title="New tab  (Ctrl+T)" aria-label="New tab">
        <Plus size={16} />
      </button>
      <button className="tab-new tab-new-multi" onClick={() => open(undefined, true)} title="New multi-view tab  (Ctrl+Shift+M)" aria-label="New multi-view tab">
        <Grid size={16} />
      </button>
    </div>
  )

  return (
    <>
      {tabs.map((tab) => (
        <div key={tab.id} className="tab-page" hidden={tab.id !== activeId}>
          {tab.multi ? (
            <MultiView
              slot={tab.id}
              tabBar={bar}
              tabMuted={!!muted[tab.id]}
              active={tab.id === activeId}
              onInfo={(next) => setInfo((all) => ({ ...all, [tab.id]: next }))}
              onOpenInNewTab={open}
            />
          ) : (
          <App
            slot={tab.id}
            active={tab.id === activeId}
            tabMuted={!!muted[tab.id]}
            initialWatch={tab.initial}
            tabBar={bar}
            onInfo={(next) => setInfo((all) => ({ ...all, [tab.id]: next }))}
            onOpenInNewTab={open}
          />
          )}
        </div>
      ))}
      <Onboarding />
    </>
  )
}
