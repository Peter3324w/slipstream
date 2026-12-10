import { useEffect, useRef, type RefObject } from 'react'
import type { ChannelSummary, ResolveFailure, ResolvedStream } from '@shared/types'

/** Where a tab's stream is: nothing, being looked up, on screen, or failed. */
export type Phase =
  | { kind: 'idle' }
  | { kind: 'resolving'; channel: string }
  | { kind: 'playing'; stream: ResolvedStream }
  | { kind: 'error'; reason: ResolveFailure; message: string }

/** What a tab shows in the tab bar. */
export interface TabInfo {
  label: string
  state: 'idle' | 'loading' | 'live' | 'vod' | 'error'
  /** The channel's picture when it is a favourite (the rail already has it). */
  avatar: string | null
  /** A multi-view tab, drawn with a grid icon. */
  multi?: boolean
}

interface TabChrome {
  phase: Phase
  channel: string | null
  profileLogin: string | null
  rows: ChannelSummary[]
  /** False while another tab is in front: the window title is left to it. */
  active: boolean
  tabbed: boolean
  onInfo?: (info: TabInfo) => void
  inputRef: RefObject<HTMLInputElement | null>
}

/** What this tab tells the window around it: its title, its tab and its focus. */
export function useTabChrome({ phase, channel, profileLogin, rows, active, tabbed, onInfo, inputRef }: TabChrome): void {
  // A ref, so a new callback from the tab bar does not count as a change.
  const onInfoRef = useRef(onInfo)
  useEffect(() => {
    onInfoRef.current = onInfo
  }, [onInfo])

  useEffect(() => {
    if (!active) return
    document.title = phase.kind === 'playing' ? `${phase.stream.channel.author} - Slipstream` : 'Slipstream'
  }, [phase, active])

  useEffect(() => {
    const info: Omit<TabInfo, 'avatar'> & { login: string | null } =
      phase.kind === 'playing'
        ? { label: phase.stream.channel.author, state: phase.stream.kind === 'vod' ? 'vod' : 'live', login: phase.stream.channel.login }
        : phase.kind === 'resolving'
          ? { label: phase.channel, state: 'loading', login: channel }
          : phase.kind === 'error'
            ? { label: channel ?? 'Error', state: 'error', login: channel }
            : { label: profileLogin ?? 'New tab', state: 'idle', login: profileLogin }
    const avatar = info.login ? (rows.find((r) => r.login === info.login)?.avatar ?? null) : null
    onInfoRef.current?.({ label: info.label, state: info.state, avatar })
  }, [phase, channel, profileLogin, rows])

  // A new, empty tab is for typing a channel: put the cursor in the search box.
  useEffect(() => {
    if (tabbed && active && phase.kind === 'idle' && !profileLogin) inputRef.current?.focus()
  }, [tabbed, active, phase.kind, profileLogin, inputRef])
}
