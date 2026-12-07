import { useSyncExternalStore } from 'react'
import type { ChannelSummary } from '@shared/types'

/*
 * The live channels the signed-in account follows, for the favourites column.
 * One poll for the whole window (every tab, single or multi-view, reads the
 * same store), running only while something shows it and while signed in.
 * Main asks Twitch for followed streams that are live, so this is a few
 * requests a minute however many channels are followed.
 */

const POLL_MS = 60_000
let rows: ChannelSummary[] = []
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | null = null
let stopAuth: (() => void) | null = null
let signedIn = false

const emit = (): void => {
  for (const l of listeners) l()
}

async function load(): Promise<void> {
  const api = window.slipstream?.follows
  if (!api || !signedIn) return
  const next = await api.live().catch(() => null)
  // Signed out (or every view closed) while it was on its way: drop it.
  if (!signedIn) return
  rows = next ?? []
  emit()
}

function setSignedIn(value: boolean): void {
  if (value === signedIn) return
  signedIn = value
  if (signedIn) void load()
  else {
    rows = []
    emit()
  }
}

function start(): void {
  const auth = window.slipstream?.auth
  if (!auth || !window.slipstream?.follows) return
  void auth.status().then((s) => setSignedIn(s.state === 'signed_in')).catch(() => undefined)
  stopAuth = auth.onChanged((s) => setSignedIn(s.state === 'signed_in'))
  timer = setInterval(() => void load(), POLL_MS)
}

function stop(): void {
  if (timer) clearInterval(timer)
  timer = null
  stopAuth?.()
  stopAuth = null
  signedIn = false
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) start()
  return () => {
    listeners.delete(listener)
    if (!listeners.size) stop()
  }
}

export function useFollowing(): ChannelSummary[] {
  return useSyncExternalStore(subscribe, () => rows)
}
