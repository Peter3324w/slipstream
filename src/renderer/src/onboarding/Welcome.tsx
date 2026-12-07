import { useEffect, useState } from 'react'
import { Mascot } from './Mascot'
import { HELP_URL, openLink } from './links'
import { Help, Play } from '../components/Icons'

/* First launch: the mascot welcome card, the same one as PlayTime, Kinora,
   ScreenColor and Swift. One real choice, the tour; skipping leaves a pointer
   at the options menu instead (TipsPointer), where the tour can be replayed. */

export function WelcomeModal({ onTour, onSkip }: { onTour: () => void; onSkip: () => void }): React.JSX.Element {
  return (
    <div className="onboard-backdrop" onClick={onSkip}>
      <div className="welcome mascot-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <button className="onboard-close" onClick={() => openLink(HELP_URL)}
          title="Help, on Peter’s Cave" aria-label="Help, on Peter’s Cave">
          <Help size={17} />
        </button>
        <div className="mascot-layout">
          <Mascot pose="wave" />
          <div className="mascot-body">
            <h2 id="welcome-title">Welcome to Slipstream</h2>
            <p>
              Twitch, light: live channels and past broadcasts in tabs, up to nine streams side by side,
              and chat beside the picture. Take a short tour to find your way around.
            </p>
            <div className="mascot-actions">
              <button className="onboard-primary" onClick={onTour} autoFocus>
                <Play size={15} /> Take the tour
              </button>
              <button className="onboard-soft" onClick={onSkip}>Skip for now</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* After Skip: a small callout beside the options menu, where the tour lives.
   It doesn't block anything, and goes by itself after a while. */
export function TipsPointer({ onClose }: { onClose: () => void }): React.JSX.Element | null {
  const [pos, setPos] = useState<{ ring: React.CSSProperties; left: number; top: number } | null>(null)
  useEffect(() => {
    const place = (): void => {
      const el = document.querySelector('.tab-page:not([hidden]) .chat-menu-trigger')
      if (!el) { setPos(null); return }
      const r = el.getBoundingClientRect()
      // Below the button, its right edge lined up with the button's.
      setPos({ ring: { left: r.left - 4, top: r.top - 4, width: r.width + 8, height: r.height + 8 }, left: r.right, top: r.bottom + 16 })
    }
    place()
    window.addEventListener('resize', place)
    const t = setTimeout(onClose, 9000)
    return () => {
      window.removeEventListener('resize', place)
      clearTimeout(t)
    }
  }, [onClose])
  if (!pos) return null
  return (
    <>
      <div className="tips-ring" style={pos.ring} />
      <div className="tips-pointer" style={{ left: pos.left, top: pos.top }} role="status">
        <Mascot pose="wave" lines="tips" size={64} bubble={false} className="tips-pointer-mascot" />
        <div className="tips-pointer-text">
          <strong>The tour lives here</strong>
          <span>Open this menu whenever you want to take it.</span>
        </div>
        <button className="tc-btn tc-next" onClick={onClose}>OK</button>
      </div>
    </>
  )
}
