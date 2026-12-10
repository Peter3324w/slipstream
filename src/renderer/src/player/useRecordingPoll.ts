import { useEffect, type RefObject } from 'react'
import type { TabBridge } from '../lib/appHelpers'
import type { PauseRecording, RecordingState } from './pauseRecording'

/**
 * While a paused stream is being recorded: tell main where playback is once a
 * second, so it knows which segments are still needed, and surface any error
 * the recorder hit.
 */
export function useRecordingPoll(
  kind: RecordingState['kind'],
  bridgeRef: RefObject<TabBridge>,
  recordingRef: RefObject<PauseRecording | null>,
  videoRef: RefObject<HTMLVideoElement | null>
): void {
  useEffect(() => {
    // Kind first: without a preload bridge dvr() would throw on mount.
    if (kind !== 'recording') return
    const api = bridgeRef.current.dvr()
    if (!api) return
    const coordinator = recordingRef.current
    let cancelled = false
    let polling = false
    const tick = async (): Promise<void> => {
      if (polling) return
      polling = true
      try {
        await api.position(videoRef.current?.currentTime ?? 0)
        const status = await api.status()
        if (!cancelled && coordinator === recordingRef.current && status.error) coordinator?.reportError(status.error)
      } catch (error) {
        if (!cancelled) coordinator?.reportError(error instanceof Error ? error.message : String(error))
      } finally { polling = false }
    }
    const timer = setInterval(() => void tick(), 1000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [kind, bridgeRef, recordingRef, videoRef])
}
