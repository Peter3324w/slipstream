import { displayBridge } from '../../renderer/src/player/display'

/** The app asks Android; a phone browser can only turn while in fullscreen. */
export const canTurn = (): boolean => !!displayBridge() || document.fullscreenEnabled

export async function turnPhone(to: 'landscape' | 'portrait'): Promise<void> {
  const bridge = displayBridge()
  if (bridge) return bridge.setOrientation(to)
  try {
    if (to === 'portrait') {
      if (document.fullscreenElement) await document.exitFullscreen()
      return
    }
    await document.documentElement.requestFullscreen()
    // Missing from TypeScript's DOM types, because Safari does not have it.
    const orientation = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
    await orientation.lock?.('landscape')
  } catch (error) {
    console.warn('Could not turn the screen', error)
  }
}

/** Hand rotation back to the phone, undoing any turn asked for above. */
export function freeRotation(): void {
  void displayBridge()?.setOrientation('unspecified')
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
}
