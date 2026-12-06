// One file, one job: CSS files stay under 1,200 lines like the code does
// (oxlint's max-lines covers .ts/.tsx). A stylesheet that truly can't split
// says why near its top with a "max-lines:" comment.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const MAX_LINES = 1200
const SKIP = new Set(['node_modules', 'out', 'release', 'dist', 'android', 'resources', '.git'])

function* cssFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue
    const full = join(dir, e.name)
    if (e.isDirectory()) yield* cssFiles(full)
    else if (e.name.endsWith('.css')) yield full
  }
}

let failed = false
for (const file of cssFiles('src')) {
  const text = readFileSync(file, 'utf8')
  const lines = text.split(/\r?\n/).length
  if (lines > MAX_LINES && !/max-lines:/.test(text.slice(0, 2000))) {
    console.error(`${file}: ${lines} lines (limit ${MAX_LINES}). Split it, or say why at the top with "max-lines:".`)
    failed = true
  }
}
if (failed) process.exit(1)
console.log('CSS line check passed.')
