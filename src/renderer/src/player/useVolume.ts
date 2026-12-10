import { useEffect, useState, type RefObject } from 'react'

const VOLUME_KEY = 'slipstream.volume'

/** Volume and mute, saved across launches. */
export function useVolume(videoRef: RefObject<HTMLVideoElement | null>, tabMuted: boolean) {
  const [volume, setVolume] = useState(() => Number(localStorage.getItem(VOLUME_KEY) ?? 0.6))
  const [muted, setMuted] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.volume = volume
    // Every tab plays its sound unless it is muted from the tab bar.
    video.muted = muted || tabMuted
    localStorage.setItem(VOLUME_KEY, String(volume))
  }, [volume, muted, tabMuted, videoRef])

  return {
    volume,
    muted,
    /** Raising the volume unmutes, the way every player does. */
    changeVolume: (v: number): void => {
      setVolume(v)
      if (v > 0) setMuted(false)
    },
    toggleMute: (): void => setMuted((v) => !v)
  }
}
