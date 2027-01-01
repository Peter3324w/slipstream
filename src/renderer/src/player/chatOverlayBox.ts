/**
 * Where the fullscreen chat sits and how see-through it is, as plain numbers.
 *
 * The box is kept as fractions of the screen, so the same choice still fits
 * after moving to a bigger or smaller monitor.
 */
export interface Box { x: number; y: number; w: number; h: number }
export interface Screen { width: number; height: number }
/** The sides being dragged: 'n', 'se'... or 'move' for the whole box. */
export type Grip = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const GRIPS: Grip[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

/** Smallest useful box, in px: a few short messages and the bar's buttons. */
export const MIN_WIDTH = 220
export const MIN_HEIGHT = 120

const BOX_KEY = 'slipstream.chatOverlayBox'
const FILL_KEY = 'slipstream.chatOverlayFill'

type Store = Pick<Storage, 'getItem' | 'setItem'>

const clamp = (n: number, low: number, high: number): number => Math.min(Math.max(n, low), Math.max(low, high))

/** Big enough to use and wholly on screen. */
export function fit(box: Box, screen: Screen): Box {
  const w = clamp(box.w, Math.min(1, MIN_WIDTH / screen.width), 1)
  const h = clamp(box.h, Math.min(1, MIN_HEIGHT / screen.height), 1)
  return { x: clamp(box.x, 0, 1 - w), y: clamp(box.y, 0, 1 - h), w, h }
}

/** The box after its grip has been dragged by dx, dy px from where it started. */
export function drag(from: Box, grip: Grip, dx: number, dy: number, screen: Screen): Box {
  const mx = dx / screen.width
  const my = dy / screen.height
  if (grip === 'move') return fit({ ...from, x: from.x + mx, y: from.y + my }, screen)

  // Only the dragged edge moves; the one opposite stays exactly where it was.
  const minW = Math.min(1, MIN_WIDTH / screen.width)
  const minH = Math.min(1, MIN_HEIGHT / screen.height)
  let left = from.x
  let top = from.y
  let right = from.x + from.w
  let bottom = from.y + from.h
  if (grip.includes('w')) left = clamp(left + mx, 0, right - minW)
  if (grip.includes('e')) right = clamp(right + mx, left + minW, 1)
  if (grip.includes('n')) top = clamp(top + my, 0, bottom - minH)
  if (grip.includes('s')) bottom = clamp(bottom + my, top + minH, 1)
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** Top right, the width of the normal chat column and under half the height.
 *  On a phone it starts below the player's top row of buttons (48px). */
export function defaultBox(screen: Screen): Box {
  const w = 340 / screen.width
  return fit({ x: 1 - w - 24 / screen.width, y: Math.max(0.08, 48 / screen.height), w, h: 0.45 }, screen)
}

export function loadBox(store: Store, screen: Screen): Box {
  try {
    const saved = JSON.parse(store.getItem(BOX_KEY) ?? 'null') as Partial<Box> | null
    if (saved && [saved.x, saved.y, saved.w, saved.h].every(Number.isFinite)) return fit(saved as Box, screen)
  } catch { /* unreadable: start again from the default */ }
  return defaultBox(screen)
}

export function saveBox(store: Store, box: Box): void {
  store.setItem(BOX_KEY, JSON.stringify(box))
}

/** How solid the background is, 0 (none) to 100. None until the viewer picks. */
export function loadFill(store: Store): number {
  const saved = Number(store.getItem(FILL_KEY) ?? 0)
  return Number.isFinite(saved) ? clamp(saved, 0, 100) : 0
}

export function saveFill(store: Store, fill: number): void {
  store.setItem(FILL_KEY, String(fill))
}
