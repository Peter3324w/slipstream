import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { HOLD_MS, pressAndHold } from '../src/renderer/src/player/pressAndHold.ts'
import { defaultBox } from '../src/renderer/src/player/chatOverlayBox.ts'

function setup(t) {
  mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => mock.timers.reset())
  const target = new EventTarget()
  const held = []
  const undo = pressAndHold(target, (x, y) => held.push([x, y]))
  const send = (type, props = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { isPrimary: true, button: 0, clientX: 50, clientY: 60, ...props })
    target.dispatchEvent(event)
    return event
  }
  return { held, send, undo }
}

test('a resting finger opens the menu where it is, and lifting it is not a tap', (t) => {
  const { held, send } = setup(t)
  send('pointerdown')
  send('pointermove', { clientX: 54 })
  mock.timers.tick(HOLD_MS)
  assert.deepEqual(held, [[50, 60]])
  send('pointerup')
  assert.equal(send('click').defaultPrevented, true)
  // The next tap is an ordinary one again.
  send('pointerdown')
  send('pointerup')
  assert.equal(send('click').defaultPrevented, false)
})

test('a tap, a scroll, a drag and a pinch are not a hold', (t) => {
  const { held, send } = setup(t)
  for (const [type, props] of [
    ['pointerup', {}], ['pointercancel', {}], ['pointermove', { clientY: 90 }], ['pointerdown', { isPrimary: false }]
  ]) {
    send('pointerdown')
    send(type, props)
    mock.timers.tick(HOLD_MS * 2)
  }
  assert.deepEqual(held, [])
})

test('nothing fires after it is undone', (t) => {
  const { held, send, undo } = setup(t)
  send('pointerdown')
  undo()
  mock.timers.tick(HOLD_MS * 2)
  assert.deepEqual(held, [])
})

test('on a phone the chat starts clear of the buttons along the top', () => {
  const box = defaultBox({ width: 800, height: 360 })
  assert.ok(box.y * 360 >= 48 - 1e-9)
  assert.ok(box.y + box.h < 0.6)
})
