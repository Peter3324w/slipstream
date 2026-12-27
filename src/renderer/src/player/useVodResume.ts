import { useEffect, type RefObject } from 'react'
import { createVodPositions, trackPosition } from './vodPositions'

const positions = createVodPositions({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value)
})

/** Where to start this VOD, or undefined if it was never left partway. */
export const vodResumeAt = (id: string | undefined): number | undefined => id ? positions.read(id) : undefined

/** Remembers how far into this VOD the video gets. Live has no id, and is left alone. */
export function useVodResume(videoRef: RefObject<HTMLVideoElement | null>, id: string | undefined): void {
  useEffect(() => {
    const video = videoRef.current
    if (!video || !id) return
    const track = trackPosition(video, (seconds, duration) => positions.save(id, seconds, duration))
    // A phone may end an app in the background without another word.
    window.addEventListener('pagehide', track.flush)
    document.addEventListener('visibilitychange', track.flush)
    return () => {
      window.removeEventListener('pagehide', track.flush)
      document.removeEventListener('visibilitychange', track.flush)
      track.stop()
    }
  }, [videoRef, id])
}
