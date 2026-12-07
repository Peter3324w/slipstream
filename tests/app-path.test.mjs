import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, sep } from 'node:path'
import { resolveAppPath } from '../src/main/app-path.ts'

const root = join(process.cwd(), 'out', 'renderer')

test('app:// serves files inside the built renderer', () => {
  assert.equal(resolveAppPath(root, 'app://slipstream/index.html'), join(root, 'index.html'))
  assert.equal(resolveAppPath(root, 'app://slipstream/'), join(root, 'index.html'))
  assert.equal(resolveAppPath(root, 'app://slipstream/assets/index-abc.js'), join(root, 'assets', 'index-abc.js'))
})

// The property that matters: whatever the URL, the answer is a file inside the
// folder or nothing. (The URL parser folds a literal or encoded ".." itself, so
// some of these land inside, harmlessly, on files that do not exist.)
test('app:// never reaches outside the folder', () => {
  for (const url of [
    'app://slipstream/../../main/index.js',
    'app://slipstream/%2e%2e/%2e%2e/package.json',
    'app://slipstream/..%2f..%2fpackage.json',
    'app://slipstream/..%5c..%5cpackage.json',
    'app://slipstream/assets/..%5c..%5c..%5cpackage.json',
    'app://slipstream/C:%5cWindows%5cwin.ini',
    'app://slipstream/C:/Windows/win.ini',
    'app://slipstream/%5c%5c127.0.0.1%5cc$%5cWindows%5cwin.ini',
    'app://slipstream//127.0.0.1/c$/Windows/win.ini'
  ]) {
    const file = resolveAppPath(root, url)
    assert.ok(file === null || file.startsWith(root + sep), `${url} -> ${file}`)
  }
})

test('app:// refuses other hosts, schemes, null bytes and broken encoding', () => {
  for (const url of [
    'app://slipstream/index.html%00.js',
    'app://slipstream/%E0%A4%A',
    'app://elsewhere/index.html',
    'file:///C:/Windows/win.ini',
    'not a url'
  ]) assert.equal(resolveAppPath(root, url), null, url)
})
