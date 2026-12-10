import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Player, QualityLevel } from './hls'

const QUALITY_KEY = 'slipstream.quality'

/** The quality menu: what the stream offers, what plays, and what you chose. */
export function useQuality(playerRef: RefObject<Player | null>) {
  const [levels, setLevels] = useState<QualityLevel[]>([])
  /** What hls.js is actually playing. Under ABR this moves on its own. */
  const [activeLevel, setActiveLevel] = useState(-1)
  /**
   * What the viewer asked for, as a label rather than an index, because level
   * indices are per-manifest and mean nothing on the next channel. null = Auto.
   */
  const [pinnedLabel, setPinnedLabel] = useState<string | null>(() =>
    localStorage.getItem(QUALITY_KEY)
  )
  const pinnedRef = useRef<string | null>(pinnedLabel)

  useEffect(() => {
    pinnedRef.current = pinnedLabel
  }, [pinnedLabel])

  const pick = (label: string | null): void => {
    pinnedRef.current = label
    setPinnedLabel(label)
    if (label === null) {
      localStorage.removeItem(QUALITY_KEY)
      playerRef.current?.setLevel(-1)
    } else {
      localStorage.setItem(QUALITY_KEY, label)
      const match = levels.find((l) => l.label === label)
      if (match) playerRef.current?.setLevel(match.index)
    }
  }

  return { levels, setLevels, activeLevel, setActiveLevel, pinnedLabel, setPinnedLabel, pinnedRef, pick }
}
