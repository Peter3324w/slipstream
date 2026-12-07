/* When Slipstream asks for support (the cheering mascot), kept free of
   Electron so it can be tested. Carried over from Swift Downloader (and
   Kinora and ScreenColor before it).
   "Use" is counted two ways: opening Slipstream, and days a stream actually
   played. The first time waits for a second open on a later day, or a week of
   watching days. After that it comes back every 30 days, however it was
   closed, or 6 months (182 days) after a contribution. */

export const SUPPORT_ACTIVE_DAYS = 7
export const SUPPORT_EVERY_DAYS = 30
export const SUPPORT_AFTER_CONTRIBUTION_DAYS = 182
export const WELCOME_QUIET_MS = 12 * 60 * 60 * 1000
const CAP = 1_000_000
const DAY_MS = 24 * 60 * 60 * 1000

export interface Experience {
  launches: number
  firstOpenDay: string | null
  activeDays: number
  lastActiveDay: string | null
  supportShownDay: string | null
  supportWaitDays: number
}

export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Whole calendar days from a day key to `now` (local time, so DST can't skew it). */
export function daysSince(key: string, now: Date): number {
  const [y, m, d] = key.split('-').map(Number)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((today.getTime() - new Date(y, m - 1, d).getTime()) / DAY_MS)
}

export const freshExperience = (): Experience => ({
  launches: 0, firstOpenDay: null, activeDays: 0, lastActiveDay: null, supportShownDay: null, supportWaitDays: SUPPORT_EVERY_DAYS
})

/** Whatever was saved, made safe: bad or missing fields fall back to fresh. */
export function cleanExperience(v: unknown): Experience {
  const f = freshExperience()
  if (!v || typeof v !== 'object') return f
  const o = v as Record<string, unknown>
  const count = (n: unknown): number => (Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) <= CAP ? (n as number) : 0)
  const day = (s: unknown): string | null => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null)
  return {
    launches: count(o.launches),
    firstOpenDay: day(o.firstOpenDay),
    activeDays: count(o.activeDays),
    lastActiveDay: day(o.lastActiveDay),
    supportShownDay: day(o.supportShownDay),
    supportWaitDays: o.supportWaitDays === SUPPORT_AFTER_CONTRIBUTION_DAYS ? SUPPORT_AFTER_CONTRIBUTION_DAYS : SUPPORT_EVERY_DAYS
  }
}

export function recordLaunch(x: Experience, now: Date): Experience {
  return { ...x, launches: Math.min(CAP, x.launches + 1), firstOpenDay: x.firstOpenDay ?? dayKey(now) }
}

/** At most once per calendar day. */
export function markActive(x: Experience, now: Date): Experience {
  const today = dayKey(now)
  if (x.lastActiveDay === today) return x
  return { ...x, activeDays: Math.min(CAP, x.activeDays + 1), lastActiveDay: today }
}

/** The card was shown and closed: the next one is 30 days out, or 6 months after Contribute. */
export const markShown = (x: Experience, now: Date, contributed = false): Experience => ({
  ...x,
  supportShownDay: dayKey(now),
  supportWaitDays: contributed ? SUPPORT_AFTER_CONTRIBUTION_DAYS : SUPPORT_EVERY_DAYS
})

export function supportDue(x: Experience, now: Date): boolean {
  if (x.supportShownDay) return daysSince(x.supportShownDay, now) >= x.supportWaitDays
  const laterOpen = x.launches >= 2 && x.firstOpenDay !== null && x.firstOpenDay !== dayKey(now)
  return laterOpen || x.activeDays >= SUPPORT_ACTIVE_DAYS
}

/** Never in the same sitting as the welcome. */
export const welcomeQuiet = (welcomedAt: number | null, now: number): boolean => !welcomedAt || now - welcomedAt >= WELCOME_QUIET_MS
