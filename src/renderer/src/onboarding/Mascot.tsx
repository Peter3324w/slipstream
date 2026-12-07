import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { mascotSvg, MASCOT_LINES } from './mascot-svg'

/* PlayTime's mascot, as in Swift and Kinora: she breathes, blinks, waves and
   follows the pointer with her eyes, with a line in a speech bubble. `pose` is
   "wave" (one arm) or "cheer" (both, hopping); `size` is the drawing's width. */
interface Props {
  pose?: 'wave' | 'cheer'
  lines?: keyof typeof MASCOT_LINES
  size?: number
  bubble?: boolean
  className?: string
}

export function Mascot({ pose = 'wave', lines = 'wave', size = 180, bubble = true, className = '' }: Props): React.JSX.Element {
  const raw = useId()
  const id = `mascot-${raw.replace(/[^a-z0-9]/gi, '')}`
  const svg = useMemo(() => mascotSvg(id), [id])
  // A random line, picked once when the card opens.
  const [pick] = useState(() => Math.random())
  const all = MASCOT_LINES[lines] ?? MASCOT_LINES.wave
  const line = all[Math.floor(pick * all.length)]
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const irises = [...el.querySelectorAll('.wm-iris')]
    const onMove = (e: PointerEvent): void => {
      const r = el.getBoundingClientRect()
      const gx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / 300)) * 3.2
      const gy = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / 300)) * 3
      for (const iris of irises) iris.setAttribute('transform', `translate(${gx.toFixed(2)} ${gy.toFixed(2)})`)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [svg])
  return (
    <div className={`mascot-panel ${className}`} data-mascot-panel={pose} aria-hidden="true">
      {bubble && <div className="pm-bubble">{line}</div>}
      <div ref={ref} className="pm-holder" style={{ width: size }} dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  )
}
