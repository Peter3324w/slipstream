import { useEffect, type RefObject } from 'react'

/** The picture's shape as --video-ar on the stage, for sizing its box on desktop (see 09-stream-info.css). */
export function useVideoAspect(
  videoRef: RefObject<HTMLVideoElement | null>,
  stageRef: RefObject<HTMLElement | null>
): void {
  useEffect(() => {
    const video = videoRef.current
    const stage = stageRef.current
    if (!video || !stage) return
    const measure = (): void => {
      if (video.videoWidth && video.videoHeight) stage.style.setProperty('--video-ar', String(video.videoWidth / video.videoHeight))
    }
    video.addEventListener('loadedmetadata', measure)
    video.addEventListener('resize', measure)
    return () => {
      video.removeEventListener('loadedmetadata', measure)
      video.removeEventListener('resize', measure)
    }
  }, [videoRef, stageRef])
}
