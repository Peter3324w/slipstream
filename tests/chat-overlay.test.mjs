import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultBox, drag, fit, loadBox, loadFill, MIN_HEIGHT, MIN_WIDTH, saveBox, saveFill } from '../src/renderer/src/player/chatOverlayBox.ts'

const screen = { width: 2000, height: 1000 }
const box = { x: 0.5, y: 0.2, w: 0.2, h: 0.4 }
const near = (a, b) => { for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k}: ${a[k]} vs ${b[k]}`) }

function memory() {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

test('dragging the bottom edge changes only the height', () => {
  near(drag(box, 's', 300, 100, screen), { ...box, h: 0.5 })
})

test('dragging the top left corner leaves the bottom right where it was', () => {
  near(drag(box, 'nw', -200, 100, screen), { x: 0.4, y: 0.3, w: 0.3, h: 0.3 })
})

test('an edge stops at the smallest size instead of pushing the box along', () => {
  const small = drag(box, 'nw', 5000, 5000, screen)
  near(small, { x: 0.7 - MIN_WIDTH / 2000, y: 0.6 - MIN_HEIGHT / 1000, w: MIN_WIDTH / 2000, h: MIN_HEIGHT / 1000 })
})

test('it cannot leave the screen', () => {
  near(drag(box, 'move', 9000, -9000, screen), { ...box, x: 0.8, y: 0 })
  near(drag(box, 'se', 9000, 9000, screen), { ...box, w: 0.5, h: 0.8 })
})

test('a box saved on a big screen is still usable on a small one', () => {
  const small = { width: 800, height: 600 }
  const next = fit({ x: 0.95, y: 0.95, w: 0.05, h: 0.05 }, small)
  assert.ok(next.w * 800 >= MIN_WIDTH - 1e-6 && next.x + next.w <= 1 + 1e-9)
  assert.ok(next.h * 600 >= MIN_HEIGHT - 1e-6 && next.y + next.h <= 1 + 1e-9)
})

test('size and background are remembered; damaged values fall back', () => {
  const disk = memory()
  assert.equal(loadFill(disk), 0)
  near(loadBox(disk, screen), defaultBox(screen))
  saveBox(disk, box)
  saveFill(disk, 45)
  near(loadBox(disk, screen), box)
  assert.equal(loadFill(disk), 45)
  disk.setItem('slipstream.chatOverlayBox', '{oops')
  disk.setItem('slipstream.chatOverlayFill', 'lots')
  near(loadBox(disk, screen), defaultBox(screen))
  assert.equal(loadFill(disk), 0)
})
