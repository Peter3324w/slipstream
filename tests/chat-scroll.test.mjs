import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'

const out = await build({
  entryPoints: ['src/renderer/src/chat/messageList.ts'], bundle: true, write: false, format: 'esm',
  alias: { '@shared': './src/shared', '@': './src/renderer/src' }
})
const { ChatList } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`)

/** Just enough of a scrolling element: the browser resets scrollTop when it is hidden. */
function setup() {
  let resized
  globalThis.ResizeObserver = class {
    constructor(run) { resized = run }
    observe() {}
    disconnect() {}
  }
  const root = Object.assign(new EventTarget(), {
    scrollTop: 1500, scrollHeight: 2000, clientHeight: 500, replaceChildren() {}
  })
  const pins = []
  const list = new ChatList(root, 250, (pinned) => pins.push(pinned))
  resized()
  const resize = (clientHeight, scrollHeight, scrollTop) => {
    Object.assign(root, { clientHeight, scrollHeight, scrollTop })
    // The browser runs scroll handlers before resize observers.
    root.dispatchEvent(new Event('scroll'))
    resized()
  }
  return { root, list, pins, resize }
}

test('chat follows the latest message again after being hidden and shown', () => {
  const { root, pins, resize } = setup()
  resize(0, 0, 0)
  resize(500, 2400, 0)
  assert.equal(root.scrollTop, 2400)
  assert.deepEqual(pins, [])
})

test('chat stays at the latest message when the phone turns', () => {
  const { root, resize } = setup()
  resize(300, 2600, 1500)
  assert.equal(root.scrollTop, 2600)
})

test('scrolling up by hand still stops chat following', () => {
  const { root, pins, resize } = setup()
  root.scrollTop = 200
  root.dispatchEvent(new Event('scroll'))
  assert.deepEqual(pins, [false])
  resize(300, 2600, 200)
  assert.equal(root.scrollTop, 200)
})
