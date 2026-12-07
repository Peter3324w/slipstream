import { useCallback, useEffect, useState } from 'react'
import { TipsPointer, WelcomeModal } from './Welcome'
import { SupportPrompt, WELCOMED_AT } from './Support'
import { Tour } from './Tour'

/*
 * The first-run cards for the whole window, mounted once beside the tabs:
 * the mascot welcome, then the tour or a pointer at the options menu, and
 * later the support card. Anything can start the tour again with
 * startTour() (the options menu does).
 *
 * Dev only, for design review: Ctrl+Shift+W shows the welcome again and
 * Ctrl+Shift+S the support card (closing it saves nothing).
 */

const TOUR_EVENT = 'slipstream:tour'
export const startTour = (): void => {
  window.dispatchEvent(new Event(TOUR_EVENT))
}

export function Onboarding(): React.JSX.Element {
  const [welcome, setWelcome] = useState(() => !localStorage.getItem(WELCOMED_AT))
  const [tipsHint, setTipsHint] = useState(false)
  const [tourStep, setTourStep] = useState(-1)
  const [supportPreview, setSupportPreview] = useState(false)

  const closeWelcome = useCallback((): void => {
    setWelcome(false)
    // Saved on close, so the support card keeps 12 hours clear of it.
    localStorage.setItem(WELCOMED_AT, String(Date.now()))
  }, [])
  const tour = useCallback((): void => {
    closeWelcome()
    setTipsHint(false)
    setTourStep(0)
  }, [closeWelcome])
  const closeTips = useCallback(() => setTipsHint(false), [])

  useEffect(() => {
    window.addEventListener(TOUR_EVENT, tour)
    return () => window.removeEventListener(TOUR_EVENT, tour)
  }, [tour])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const onKey = (e: KeyboardEvent): void => {
      if (!e.ctrlKey || !e.shiftKey) return
      const key = e.key.toLowerCase()
      if (key === 'w') { e.preventDefault(); setTipsHint(false); setWelcome(true) }
      else if (key === 's') { e.preventDefault(); setSupportPreview(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      {welcome && <WelcomeModal onTour={tour} onSkip={() => { closeWelcome(); setTipsHint(true) }} />}
      {tipsHint && <TipsPointer onClose={closeTips} />}
      {tourStep >= 0 && <Tour step={tourStep} onStep={setTourStep} onClose={() => setTourStep(-1)} />}
      <SupportPrompt blocked={welcome || tipsHint || tourStep >= 0} preview={supportPreview} onPreviewEnd={() => setSupportPreview(false)} />
    </>
  )
}
