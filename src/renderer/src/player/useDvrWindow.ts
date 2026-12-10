import { useCallback, useEffect, useState, type RefObject } from 'react'
import type { Player } from './hls'

const EMPTY = { start: 0, end: 0, current: 0 }

/**
 * The scrubbable window. The buffer's floor and the live edge both move on
 * their own, and MSE fires no event when they do, so the bar has to be driven
 * by polling. timeupdate alone is too coarse (~4Hz, and it stops while paused).
 */
export function useDvrWindow(
  playerRef: RefObject<Player | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  playing: boolean
) {
  const [dvr, setDvr] = useState(EMPTY)

  useEffect(() => {
    if (!playing) return
    const video = videoRef.current
    const tick = (): void => {
      const next = playerRef.current?.seekableWindow()
      if (!next) return
      // Bail when nothing moved. Without this the control bar, chat pane and
      // favourites re-render four times a second while the video is paused,
      // for a bar that cannot have shifted a pixel.
      setDvr((prev) =>
        Math.abs(prev.current - next.current) < 0.1 &&
        Math.abs(prev.start - next.start) < 0.1 &&
        Math.abs(prev.end - next.end) < 0.1
          ? prev
          : next
      )
    }
    tick()
    const id = setInterval(tick, 250)
    video?.addEventListener('timeupdate', tick)
    return () => {
      clearInterval(id)
      video?.removeEventListener('timeupdate', tick)
    }
  }, [playing, playerRef, videoRef])

  const resetDvr = useCallback((): void => setDvr(EMPTY), [])
  return { dvr, resetDvr }
}
