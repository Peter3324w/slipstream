import { BrowserWindow, ipcMain } from 'electron'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { cleanExperience, markActive, markShown, recordLaunch, supportDue, type Experience } from '@shared/support-policy'

/* The support prompt's memory (experience.json in userData): opens, and days
   a stream actually played. The rules are in shared/support-policy.ts; the
   card is renderer onboarding/Support.tsx. Carried over from Swift
   Downloader (src/main/support.js there). */

export interface SupportState {
  due: boolean
}

let file = ''
let current: Experience = cleanExperience(null)
// Writes in order, so a slow save can't land after a newer one.
let writing: Promise<void> = Promise.resolve()

const publicState = (): SupportState => ({ due: supportDue(current, new Date()) })

function put(next: Experience): void {
  if (next === current) return
  current = next
  writing = writing
    .then(() => mkdir(join(file, '..'), { recursive: true }))
    .then(() => writeFile(file, JSON.stringify(current, null, 2)))
    .catch(() => undefined)
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('support:state', publicState())
}

/** Load what was saved and count this open. */
export async function initSupport(userData: string): Promise<void> {
  file = join(userData, 'experience.json')
  try {
    current = cleanExperience(JSON.parse(await readFile(file, 'utf8')))
  } catch {
    current = cleanExperience(null)
  }
  put(recordLaunch(current, new Date()))

  ipcMain.handle('support:state', (): SupportState => publicState())
  ipcMain.handle('support:dismiss', (_e, how: unknown): SupportState => {
    put(markShown(current, new Date(), how === 'contributed')) // back in 30 days, or 6 months
    return publicState()
  })
}

/** A stream started playing: today counts as a watching day (once a day). */
export function markWatched(): void {
  if (file) put(markActive(current, new Date()))
}
