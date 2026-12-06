import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allowVod, clearVodAccess, vodOutsideCdn, vodRequestAllowed } from '../src/main/vod-access.ts'

const master = (dir) => `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nhttps://d1.cloudfront.net/${dir}/chunked/index-dvr.m3u8\n`

test('each tab keeps its own VOD grant', () => {
  allowVod(master('vodA'), [], 'tab-1')
  allowVod(master('vodB'), [], 'tab-2')
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodA/chunked/0.ts'), true)
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodB/chunked/0.ts'), true)
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/other/chunked/0.ts'), false)

  // One tab stopping or changing channel leaves the other's VOD playable.
  clearVodAccess('tab-1')
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodA/chunked/0.ts'), false)
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodB/chunked/0.ts'), true)
  clearVodAccess('tab-2')
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodB/chunked/0.ts'), false)
})

test('the off-CDN check looks only at the asking tab', () => {
  allowVod('#EXTM3U\nhttps://elsewhere.example/v/index.m3u8\n', [], 'tab-3')
  allowVod(master('vodC'), [], 'tab-4')
  assert.equal(vodOutsideCdn('tab-3'), 'elsewhere.example')
  assert.equal(vodOutsideCdn('tab-4'), null)
  clearVodAccess('tab-3')
  clearVodAccess('tab-4')
})

test('the single-view app still works without a tab id', () => {
  allowVod(master('vodD'))
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodD/chunked/0.ts'), true)
  clearVodAccess()
  assert.equal(vodRequestAllowed('https://d1.cloudfront.net/vodD/chunked/0.ts'), false)
})
