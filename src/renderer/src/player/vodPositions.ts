/**
 * Where each VOD was left, so it can carry on from there. Kept on this device,
 * by VOD id, in the same place on the desktop and the phone.
 */

const KEY = 'slipstream.vodPositions'
/** Twitch deletes most VODs within weeks, so older entries lead nowhere. */
const MAX_VODS = 500
/** Closer to either end than this is "not started" or "finished". */
const START_SECONDS = 10
const END_SECONDS = 30
const SAVE_EVERY_MS = 5000

type Entry = [id: string, seconds: number]

export interface VodPositions {
  /** Seconds in, or undefined to start as usual. */
  read: (id: string) => number | undefined
  save: (id: string, seconds: number, duration: number) => void
}

export function createVodPositions(storage: Pick<Storage, 'getItem' | 'setItem'>): VodPositions {
  /** Least recently watched first. Read every time: another tab may have saved. */
  const entries = (): Entry[] => {
    try {
      const parsed = JSON.parse(storage.getItem(KEY) ?? '[]') as unknown
      if (!Array.isArray(parsed)) return []
      return parsed.filter((e): e is Entry => Array.isArray(e) && typeof e[0] === 'string' && Number.isFinite(e[1]))
    } catch {
      return []
    }
  }

  return {
    read: (id) => entries().find((entry) => entry[0] === id)?.[1],
    save: (id, seconds, duration) => {
      const next = entries().filter((entry) => entry[0] !== id)
      // A broadcast still being recorded has no finite duration, so no end.
      if (seconds >= START_SECONDS && !(seconds > duration - END_SECONDS)) next.push([id, Math.floor(seconds)])
      try {
        storage.setItem(KEY, JSON.stringify(next.slice(-MAX_VODS)))
      } catch {
        // Storage is full or off: the VOD still plays, it just will not resume.
      }
    }
  }
}

/**
 * Follows a playing video and reports its place now and then, when it pauses,
 * and one last time on stop. It remembers the last real position itself,
 * because by the time a player is torn down the element's clock reads zero.
 */
export function trackPosition(
  video: HTMLVideoElement,
  save: (seconds: number, duration: number) => void,
  now: () => number = Date.now
): { flush: () => void; stop: () => void } {
  let last: { time: number; duration: number } | null = null
  let savedAt = now()
  /** False while loading, when the clock is at zero rather than at the start point. */
  let started = false

  const flush = (): void => {
    if (!last) return
    save(last.time, last.duration)
    last = null
    savedAt = now()
  }
  const note = (): void => {
    if (started) last = { time: video.currentTime, duration: video.duration }
  }
  const onPlaying = (): void => { started = true; note() }
  const onTime = (): void => {
    note()
    if (now() - savedAt >= SAVE_EVERY_MS) flush()
  }
  const onPause = (): void => { note(); flush() }
  const onEmptied = (): void => { started = false }

  const events = { playing: onPlaying, seeking: note, timeupdate: onTime, pause: onPause, emptied: onEmptied }
  for (const [name, run] of Object.entries(events)) video.addEventListener(name, run)
  return {
    flush,
    stop: () => {
      for (const [name, run] of Object.entries(events)) video.removeEventListener(name, run)
      flush()
    }
  }
}
