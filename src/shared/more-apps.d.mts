/** Types for more-apps.mjs, the More apps list shared by every app. */
export type Stage = 'out' | 'beta' | 'soon'
export interface MoreApp {
  slug: string
  name: string
  stage: Stage
  platform: string
  tagline: string
  page: string
  download: string | null
  logo: string | null
  logoData: string | null
  iconData: string | null
}
export interface MoreAppsResult {
  apps: MoreApp[]
  source: 'live' | 'cache' | 'builtin'
  fetchedAt: number | null
  /** The Cave couldn't be reached; this is the saved or built-in list. */
  offline: boolean
  /** A quick answer; a fresh list is on its way (ask with 'fresh'). */
  stale: boolean
}
/** 'now' answers at once, 'fresh' waits for the running fetch, 'force' fetches again. */
export type MoreAppsMode = 'now' | 'fresh' | 'force'
export interface MoreAppsIo {
  fetch: (url: string, init?: { signal?: AbortSignal }) => Promise<Response>
  readCache: () => unknown
  writeCache: (cache: unknown) => void
  now: () => number
  caveUrl?: string
}
export const CAVE_URL: string
export const FRESH_MS: number
export const CACHE_VERSION: number
export const STAGE_LABELS: Record<Stage, string>
export const BUILTIN: MoreApp[]
export function iconToData(svg: unknown): string | null
export function cleanList(json: unknown, caveUrl?: string): MoreApp[] | null
export function forPage(apps: MoreApp[], self: string): MoreApp[]
export function loadMoreApps(self: string, io: MoreAppsIo, opts?: { force?: boolean }): Promise<MoreAppsResult>
export function moreAppsSource(self: string, io: MoreAppsIo): { list(mode?: MoreAppsMode): Promise<MoreAppsResult>; warm(): Promise<MoreAppsResult> }
