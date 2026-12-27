import { displayBridge } from '../../renderer/src/player/display'

/** The app asks Android; a phone browser can only turn while in fullscreen. */
export const canTurn = (): boolean => !!displayBridge() || document.fullscreenEnabled

let stopWaiting: (() => void) | undefined

/**
 * Turned back upright while the phone is still held sideways, the screen has to
 * be locked or it would flip straight back. Once the phone itself is upright
 * the lock has done its job, and turning the phone works again.
 */
function unlockOnceUpright(unlock: () => void): void {
  const onTilt = ({ beta, gamma }: DeviceOrientationEvent): void => {
    // beta is the top edge lifted, gamma the side edge.
    if (beta === null || gamma === null || beta < 35 || Math.abs(gamma) > 25) return
    stopWaiting?.()
    unlock()
  }
  window.addEventListener('deviceorientation', onTilt)
  stopWaiting = () => {
    window.removeEventListener('deviceorientation', onTilt)
    stopWaiting = undefined
  }
}

export async function turnPhone(to: 'landscape' | 'portrait'): Promise<void> {
  stopWaiting?.()
  try {
    const bridge = displayBridge()
    if (bridge) {
      await bridge.setOrientation(to)
      if (to === 'portrait') unlockOnceUpright(() => void bridge.setOrientation('unspecified'))
      return
    }
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
    // Missing from TypeScript's DOM types, because Safari does not have it.
    const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
    await orientation.lock?.(to)
  } catch (error) {
    console.warn('Could not turn the screen', error)
  }
}

/** Hand rotation back to the phone, undoing any turn asked for above. */
export function freeRotation(): void {
  stopWaiting?.()
  void displayBridge()?.setOrientation('unspecified')
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
}
