import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { createAutoHide } from '../src/mobile/autoHide.ts'
import { compactCount } from '../src/mobile/format.ts'

function setup(t) {
  mock.timers.enable({ apis: ['setTimeout'] })
  t.after(() => mock.timers.reset())
  const seen = []
  return { seen, hide: createAutoHide({ hideAfterMs: 3000, onChange: (v) => seen.push(v) }) }
}

test('controls fade three seconds after the last touch', (t) => {
  const { seen, hide } = setup(t)
  hide.show()
  mock.timers.tick(2000)
  hide.show()
  mock.timers.tick(2999)
  assert.deepEqual(seen, [true])
  mock.timers.tick(1)
  assert.deepEqual(seen, [true, false])
})

test('a tap toggles, and hiding by hand leaves no timer behind', (t) => {
  const { seen, hide } = setup(t)
  hide.toggle()
  hide.toggle()
  mock.timers.tick(10_000)
  assert.deepEqual(seen, [true, false])
})

test('an open menu, a drag or a pause keeps them up until the last one ends', (t) => {
  const { seen, hide } = setup(t)
  hide.show()
  hide.hold()
  hide.hold()
  mock.timers.tick(10_000)
  hide.release()
  mock.timers.tick(10_000)
  assert.deepEqual(seen, [true])
  hide.release()
  mock.timers.tick(3000)
  assert.deepEqual(seen, [true, false])
})

test('nothing fires after dispose', (t) => {
  const { seen, hide } = setup(t)
  hide.show()
  hide.dispose()
  mock.timers.tick(10_000)
  assert.deepEqual(seen, [true])
})

test('viewer counts are short', () => {
  assert.equal(compactCount(950), '950')
  assert.equal(compactCount(6512), '6.5K')
  assert.equal(compactCount(1_200_000), '1.2M')
})
