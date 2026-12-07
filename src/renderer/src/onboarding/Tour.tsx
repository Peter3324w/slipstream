import { useEffect, useRef, useState } from 'react'

/* The spotlight tour, in the PlayTime, Kinora and Swift style: a centred
   hello, then each part of the window. Targets are found in the tab in front
   (by the classes they already have); a part that is hidden right now (the favourites
   column, say) gets a centred callout instead. Replay it from the options menu. */

interface Step {
  target?: string
  placement?: 'bottom' | 'right' | 'left'
  title: string
  body: string
}

const STEPS: Step[] = [
  { title: 'Welcome to Slipstream', body: 'Twitch, without the weight: live channels and past broadcasts, tabs, multi-view and chat. Here’s a quick look around.' },
  { target: '.channel-form', placement: 'bottom', title: 'Find a channel', body: 'Type a channel name to see its page and past broadcasts, or paste a Twitch video link to play it.' },
  { target: '.tab-strip', placement: 'bottom', title: 'Tabs and multi-view', body: 'Ctrl+T opens a tab, and each keeps playing with its sound; the speaker on a tab mutes it. The grid button opens multi-view: up to nine streams side by side.' },
  { target: '.rail', placement: 'right', title: 'Your favourites', body: 'Live channels show a red dot. Click one to watch it, or Ctrl+click to open it in a new tab.' },
  { target: '.stage', placement: 'left', title: 'The player', body: 'Move the mouse over the picture for the controls. Pausing a live stream keeps your place. T is theatre mode: just the picture and chat.' },
  { target: '.chat', placement: 'left', title: 'Chat', body: 'Read chat without an account; sign in from the menu to send messages. Past broadcasts replay their chat as it was said.' },
  { target: '.toolbar-help', placement: 'bottom', title: 'Help me', body: 'This opens Peter’s Cave, where Slipstream and the other apps live, and where you can help me toward a new PC.' },
  { target: '.chat-menu-trigger', placement: 'bottom', title: 'You’re all set', body: 'Chat options, your account, appearance, and this tour again: all in this menu.' }
]

export const TOUR_LENGTH = STEPS.length

interface Props {
  step: number
  onStep: (step: number) => void
  onClose: () => void
}

export function Tour({ step, onStep, onClose }: Props): React.JSX.Element | null {
  const [spot, setSpot] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const calloutRef = useRef<HTMLDivElement>(null)
  const s = STEPS[step]

  useEffect(() => {
    if (!s) return
    const measure = (): void => {
      const W = window.innerWidth
      const H = window.innerHeight
      const cw = 330
      const ch = calloutRef.current?.offsetHeight ?? 210
      const m = 14
      const gap = 16
      const pad = 6
      const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, hi))
      const el = s.target ? document.querySelector(`.tab-page:not([hidden]) ${s.target}`) : null
      const r = el?.getBoundingClientRect()
      if (!r || !r.width || !r.height) {
        setSpot(null)
        setPos({ left: (W - cw) / 2, top: (H - ch) / 2 })
        return
      }
      setSpot({ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 })
      let left: number
      let top: number
      if (s.placement === 'left') {
        left = r.left - gap - cw
        top = r.top + r.height / 2 - ch / 2
        // A big target (the player) leaves no room beside it: sit inside its edge.
        if (left < m) left = r.right - cw - gap * 2
      } else if (s.placement === 'right') {
        left = r.right + gap
        top = r.top + r.height / 2 - ch / 2
      } else {
        left = r.right - cw
        top = r.bottom + gap
        if (top + ch > H - m) top = r.top - gap - ch
      }
      setPos({ left: clamp(left, m, W - cw - m), top: clamp(top, m, H - ch - m) })
    }
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(measure) })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
      window.removeEventListener('resize', measure)
    }
  }, [s])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') onStep(Math.min(step + 1, STEPS.length - 1))
      else if (e.key === 'ArrowLeft') onStep(Math.max(step - 1, 0))
      else return
      // The player's own keys (arrows seek) must not see these.
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step, onStep, onClose])

  if (!s) return null
  const last = step === STEPS.length - 1
  const spotStyle: React.CSSProperties = spot
    ? { ...spot, opacity: 1 }
    : { left: '50%', top: '42%', width: 0, height: 0, opacity: 0 }
  const callStyle: React.CSSProperties = pos ? { ...pos, opacity: 1 } : { opacity: 0 }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Tour">
      <div className="tour-spotlight" style={spotStyle} />
      <div className="tour-callout" ref={calloutRef} style={callStyle}>
        <div className="tc-step">Step <b>{step + 1}</b> of {STEPS.length}</div>
        <h3>{s.title}</h3>
        <p>{s.body}</p>
        <div className="tc-dots">
          {STEPS.map((_, i) => <span key={i} className={`tc-dot ${i === step ? 'on' : ''}`} />)}
        </div>
        <div className="tc-actions">
          <button className="tc-skip" onClick={onClose}>Skip tour</button>
          <span className="tc-spacer" />
          <button className="tc-btn" disabled={step === 0} onClick={() => onStep(step - 1)}>Back</button>
          <button className="tc-btn tc-next" autoFocus onClick={() => (last ? onClose() : onStep(step + 1))}>{last ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}
