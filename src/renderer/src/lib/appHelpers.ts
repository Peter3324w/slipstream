/* Small helpers for App.tsx that hold no React state. */
import type { DvrApi, ResolveResult } from '@shared/types'

export function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeFlag(key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    // A collapsed panel that forgets itself on restart is not worth an error.
  }
}

/**
 * Main asks Twitch directly first (8s token + 10s playlist caps) and only falls back
 * to streamlink (45s) when that fails, so this only fires when main is genuinely
 * stuck rather than merely slow. It exists
 * because the alternative failure mode is a spinner that never resolves, which is
 * exactly how a broken preload bridge presented: silent, and indistinguishable from
 * a slow network.
 */
export const RESOLVE_TIMEOUT_MS = 60_000

export function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      }
    )
  })
}

/** "recorded 3 days ago", for the VOD badge's tooltip. */
export function vodAge(recordedAt: number | null | undefined): string {
  if (!recordedAt) return 'A past broadcast'
  const days = Math.floor((Date.now() - recordedAt) / 86_400_000)
  if (days <= 0) return 'Recorded today'
  return `Recorded ${days} day${days === 1 ? '' : 's'} ago`
}

/**
 * The preload bridge is all or nothing. If it failed to load there is no point
 * pretending the app works - say so, and say that it is a build problem, because
 * it looks exactly like a network one.
 */
export function bridgeReady(): boolean {
  return typeof window.slipstream?.resolve === 'function'
}

/**
 * Stream calls scoped to one tab, so main can tell tabs apart (see the "slot"
 * notes in main/index.ts). Reads window.slipstream at call time, so a missing
 * bridge fails where it is used, as before.
 */
export interface TabBridge {
  resolve: (input: string) => Promise<ResolveResult>
  release: () => Promise<void>
  /** Undefined where there is no temporary recording (the mobile app). */
  dvr: () => DvrApi | undefined
}

export function tabBridge(slot: string): TabBridge {
  return {
    resolve: (input) => window.slipstream.resolve(input, slot),
    release: () => window.slipstream.release(slot),
    dvr: () => {
      const api = window.slipstream.dvr
      if (!api) return undefined
      return {
        // Main's own words, without Electron's "Error invoking remote method" wrapper.
        start: (rendition, programDateTime) => api.start(rendition, programDateTime, slot).catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''))
        }),
        status: () => api.status(slot),
        position: (mediaSeconds) => api.position(mediaSeconds, slot),
        stop: () => api.stop(slot)
      }
    }
  }
}
