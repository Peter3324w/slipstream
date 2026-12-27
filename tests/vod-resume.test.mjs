import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createVodPositions, trackPosition } from '../src/renderer/src/player/vodPositions.ts'

function memory(initial) {
  const data = new Map(initial ? [['slipstream.vodPositions', initial]] : [])
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

test('a VOD resumes where it was left, after a restart too', () => {
  const disk = memory()
  createVodPositions(disk).save('1', 3725.4, 9000)
  createVodPositions(disk).save('2', 60, 9000)
  assert.equal(createVodPositions(disk).read('1'), 3725)
  assert.equal(createVodPositions(disk).read('2'), 60)
  assert.equal(createVodPositions(disk).read('3'), undefined)
})

test('finished, or barely started, begins again from the start', () => {
  const vods = createVodPositions(memory())
  vods.save('1', 500, 9000)
  vods.save('1', 8980, 9000)
  assert.equal(vods.read('1'), undefined)
  vods.save('1', 500, 9000)
  vods.save('1', 4, 9000)
  assert.equal(vods.read('1'), undefined)
})

test('a broadcast still being recorded has no end to finish at', () => {
  const vods = createVodPositions(memory())
  vods.save('1', 8980, Infinity)
  assert.equal(vods.read('1'), 8980)
})

test('only the 500 most recently watched are kept', () => {
  const vods = createVodPositions(memory())
  for (let i = 0; i < 500; i++) vods.save(`v${i}`, 100, 9000)
  vods.save('v0', 200, 9000)
  vods.save('new', 100, 9000)
  assert.equal(vods.read('v0'), 200)
  assert.equal(vods.read('v1'), undefined)
  assert.equal(vods.read('new'), 100)
})

test('damaged or unavailable storage never breaks playback', () => {
  assert.equal(createVodPositions(memory('{oops')).read('1'), undefined)
  assert.equal(createVodPositions(memory('[["1","x"],null,["2",90]]')).read('2'), 90)
  const broken = createVodPositions({ getItem() { throw new Error('no') }, setItem() { throw new Error('full') } })
  broken.save('1', 100, 9000)
  assert.equal(broken.read('1'), undefined)
})

function player() {
  const saved = []
  const video = Object.assign(new EventTarget(), { currentTime: 0, duration: 9000 })
  let now = 0
  const track = trackPosition(video, (time) => saved.push(time), () => now)
  const at = (time, ms = 0) => { now += ms; video.currentTime = time; video.dispatchEvent(new Event('timeupdate')) }
  const fire = (name) => video.dispatchEvent(new Event(name))
  return { saved, video, track, at, fire }
}

test('nothing is saved until the picture plays, so loading cannot wipe the place', () => {
  const { saved, track, at } = player()
  at(0, 10_000)
  track.stop()
  assert.deepEqual(saved, [])
})

test('a skip counts at once, even if leaving before it has loaded', () => {
  const { saved, video, track, fire } = player()
  fire('seeking')
  video.currentTime = 100
  fire('playing')
  video.currentTime = 2400
  fire('seeking')
  track.stop()
  assert.deepEqual(saved, [2400])
})

test('saves every five seconds, on pause, and on leaving after the video is gone', () => {
  const { saved, video, track, at, fire } = player()
  video.currentTime = 100
  fire('playing')
  at(101, 1000)
  assert.deepEqual(saved, [])
  at(105, 4000)
  assert.deepEqual(saved, [105])
  at(107, 2000)
  fire('pause')
  assert.deepEqual(saved, [105, 107])
  at(109, 1000)
  // Stopping empties the element, which puts its clock back to zero.
  fire('emptied')
  at(0, 9000)
  fire('pause')
  track.stop()
  assert.deepEqual(saved, [105, 107, 109])
})
