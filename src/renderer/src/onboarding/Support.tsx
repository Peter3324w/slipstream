import { useEffect, useState } from 'react'
import { Mascot } from './Mascot'
import { CAVE_URL, FEEDBACK_URL, HELP_ME_URL, openLink } from './links'
import { welcomeQuiet } from '@shared/support-policy'
import { Close, External, Feedback, Grid, Heart } from '../components/Icons'

/* The support prompt, the cheering mascot (carried over from Swift). Main
   counts the opens and watching days (main/support.ts); this shows the card
   once it's due, 12 hours or more after the welcome, never over another
   pop-up. It's back 30 days after it closes, or 6 months after Contribute. */

const LINKS = { help: HELP_ME_URL, feedback: FEEDBACK_URL, apps: `${CAVE_URL}/` }

export const WELCOMED_AT = 'slipstream.welcomedAt'
const welcomedAt = (): number | null => Number(localStorage.getItem(WELCOMED_AT)) || null

interface Props {
  /** Another card or the tour is up. */
  blocked: boolean
  /** Dev review: show it now; closing saves nothing. */
  preview: boolean
  onPreviewEnd: () => void
}

export function SupportPrompt({ blocked, preview, onPreviewEnd }: Props): React.JSX.Element | null {
  const [due, setDue] = useState(false)
  const [show, setShow] = useState(false)
  useEffect(() => {
    const api = window.slipstream?.support
    if (!api) return
    const apply = (state: { due: boolean }): void => setDue(state.due)
    void api.state().then(apply).catch(() => undefined)
    // Slipstream can stay open for days: ask again hourly, so the 30 days
    // come round without a restart.
    const hourly = setInterval(() => void api.state().then(apply).catch(() => undefined), 60 * 60 * 1000)
    const off = api.onState(apply)
    return () => {
      clearInterval(hourly)
      off()
    }
  }, [])

  // Due and nothing in the way: wait a moment after things settle, and check
  // again now and then (a dialog may still be up).
  const eligible = due && !blocked
  useEffect(() => {
    if (!eligible || show) return
    const tryShow = (): void => {
      if (!welcomeQuiet(welcomedAt(), Date.now())) return
      if (document.querySelector('.onboard-backdrop, .scrim, [role="alertdialog"]')) return
      setShow(true)
    }
    const first = setTimeout(tryShow, 2500)
    const again = setInterval(tryShow, 60 * 1000)
    return () => {
      clearTimeout(first)
      clearInterval(again)
    }
  }, [eligible, show])

  if (!(preview || (show && due && !blocked))) return null
  const done = (how?: 'contributed'): void => {
    setShow(false)
    if (preview) { onPreviewEnd(); return }
    void window.slipstream.support?.dismiss(how).then((s) => setDue(s.due)).catch(() => undefined)
  }
  const go = (id: keyof typeof LINKS): void => {
    openLink(LINKS[id])
    done(id === 'help' ? 'contributed' : undefined)
  }
  return (
    <div className="onboard-backdrop">
      <div className="welcome mascot-dialog support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-title">
        <button className="onboard-close" onClick={() => done()} aria-label="Close" title="Close">
          <Close size={16} />
        </button>
        <div className="mascot-layout">
          <Mascot pose="cheer" lines="cheer" />
          <div className="mascot-body">
            <h2 id="support-title">Enjoying Slipstream?</h2>
            <p>
              I build Slipstream and the other Cave apps on an old laptop. If it&rsquo;s been useful, you
              can help me work toward a new PC, share feedback, or see what else I&rsquo;m making.
            </p>
            <div className="support-options">
              <button className="onboard-primary" onClick={() => go('help')} autoFocus>
                <Heart size={17} filled /> Contribute to the PC fund <External size={15} />
              </button>
              <button className="onboard-soft" onClick={() => go('feedback')}>
                <Feedback size={17} /> Give feedback <External size={15} />
              </button>
              <button className="onboard-soft" onClick={() => go('apps')}>
                <Grid size={17} /> Browse more Cave apps <External size={15} />
              </button>
            </div>
            <button className="support-skip" onClick={() => done()}>Not now</button>
          </div>
        </div>
      </div>
    </div>
  )
}
