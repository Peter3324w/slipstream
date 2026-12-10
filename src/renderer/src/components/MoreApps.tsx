import { useEffect, useRef, useState } from 'react'
import type { MoreApp, MoreAppsMode, MoreAppsResult, Stage } from '../../../shared/more-apps.mjs'
import { CAVE_URL, openLink } from '../onboarding/links'
import { Close, Grid } from './Icons'

/* More apps: Peter's other apps, from the Cave (src/shared/more-apps.mjs
   fetches and caches the list in the main process). A toolbar button beside
   Help me opens it as a sheet over the player. Grouped Out now, In beta,
   Coming soon; Slipstream itself is left out. Every link opens the app's
   Cave page in the browser, never an installer. Same page as in Kinora,
   Swift Downloader, Screen Color and PlayTime. */
const GROUPS: { stage: Stage; label: string }[] = [
  { stage: 'out', label: 'Out now' },
  { stage: 'beta', label: 'In beta' },
  { stage: 'soon', label: 'Coming soon' }
]

// The four-point star either side of the stage tag.
const Sparkle = (): React.JSX.Element => (
  <svg className="ma-spark" viewBox="0 0 10 10" aria-hidden="true">
    <path d="M5 0C5.4 3 7 4.6 10 5 7 5.4 5.4 7 5 10 4.6 7 3 5.4 0 5 3 4.6 4.6 3 5 0Z" fill="currentColor" />
  </svg>
)

const Arrow = (): React.JSX.Element => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.4 5.9 20.5 12l-6.1 6.1M3.5 12h16.8" />
  </svg>
)

const Get = (): React.JSX.Element => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.5v11m0 0-4-4m4 4 4-4M4.5 15.5v2a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-2" />
  </svg>
)

function AppTile({ app }: { app: MoreApp }): React.JSX.Element {
  if (app.logoData) {
    return (
      <span className="ma-tile">
        <img src={app.logoData} alt="" draggable={false} />
      </span>
    )
  }
  // No logo: the app's icon from the Cave, painted in the accent colour
  // (a mask, so any theme or accent recolours it).
  return (
    <span className="ma-tile ma-glyph" aria-hidden="true">
      {app.iconData ? <span className="ma-icon" style={{ WebkitMaskImage: `url("${app.iconData}")` }} /> : <Grid size={20} />}
    </span>
  )
}

function AppCard({ app }: { app: MoreApp }): React.JSX.Element {
  return (
    <article className="ma-card">
      <div className="ma-top">
        <AppTile app={app} />
        <div className="ma-id">
          <h3>{app.name}</h3>
          {app.platform && <span className="ma-platform">{app.platform}</span>}
        </div>
        <span className={`ma-pill ma-pill-${app.stage}`}>
          <Sparkle />
          {GROUPS.find((g) => g.stage === app.stage)?.label}
          <Sparkle />
        </span>
      </div>
      <p className="ma-tagline">{app.tagline}</p>
      <div className="ma-actions">
        {app.stage === 'out' && (
          <button className="btn btn-primary" onClick={() => openLink(app.page)}>
            <Get />
            Get it
          </button>
        )}
        {/* Same page as Get it: the softer way in for someone still deciding. */}
        <button className="btn" onClick={() => openLink(app.page)}>
          Learn more
          <Arrow />
        </button>
      </div>
    </article>
  )
}

function MoreAppsSheet({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [state, setState] = useState<MoreAppsResult | null>(null)
  const [busy, setBusy] = useState(false)

  const alive = useRef(false)

  // The first answer comes at once (the saved list); a stale one is swapped
  // for the fresh list when it lands. Try again forces a new fetch.
  const load = async (mode: MoreAppsMode): Promise<void> => {
    const list = window.slipstream.moreApps?.list
    if (!list) return
    setBusy(true)
    try {
      const first = await list(mode)
      if (!alive.current) return
      setState(first)
      if (first.stale) {
        const fresh = await list('fresh')
        if (alive.current) setState(fresh)
      }
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  useEffect(() => {
    alive.current = true
    void load('now')
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const apps = state?.apps ?? []
  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="ma-sheet" role="dialog" aria-label="More apps" onMouseDown={(e) => e.stopPropagation()}>
        <header className="ma-head">
          <div>
            <h2>More apps</h2>
            <p>Other apps I’ve made, all on Peter’s Cave</p>
          </div>
          <button className="toolbar-btn" onClick={onClose} aria-label="Close" title="Close">
            <Close size={16} />
          </button>
        </header>

        {state?.offline && (
          <div className="ma-offline">
            <span>
              {state.source === 'builtin'
                ? 'Couldn’t reach Peter’s Cave, so this is the list that came with Slipstream.'
                : 'Showing the list from your last visit. Peter’s Cave couldn’t be reached just now.'}
            </span>
            <button className="btn" onClick={() => void load('force')} disabled={busy}>
              Try again
            </button>
          </div>
        )}

        {!state && (
          <div className="ma-grid">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ma-card ma-ghost" />
            ))}
          </div>
        )}

        {GROUPS.map((g) => {
          const list = apps.filter((a) => a.stage === g.stage)
          if (!list.length) return null
          return (
            <section key={g.stage} className="ma-group">
              <h3 className="ma-h">{g.label}</h3>
              <div className="ma-grid">
                {list.map((a) => (
                  <AppCard key={a.slug} app={a} />
                ))}
              </div>
            </section>
          )
        })}

        {state && (
          <button className="ma-cave" onClick={() => openLink(`${CAVE_URL}/apps`)}>
            <span>
              <strong>See everything on Peter’s Cave</strong>
              <span>Screenshots, release notes and what’s coming next</span>
            </span>
            <Arrow />
          </button>
        )}
      </div>
    </div>
  )
}

/** The toolbar button and its sheet. Desktop only: the phone build has no list. */
export function MoreAppsButton(): React.JSX.Element | null {
  const [open, setOpen] = useState(false)
  if (!window.slipstream.moreApps) return null
  return (
    <>
      <button className="toolbar-btn toolbar-more-apps" onClick={() => setOpen(true)} title="More apps" aria-label="More apps">
        <Grid size={18} />
      </button>
      {open && <MoreAppsSheet onClose={() => setOpen(false)} />}
    </>
  )
}
