import type { ResolvedStream } from '@shared/types'
import type { QualityLevel } from './hls'

/**
 * What App hands to a player skin that draws its own controls (the phone's).
 * App keeps the video, chat and favourites; a skin only shows this and calls it.
 */
export interface PlayerView {
  /** Null while it is loading, or when it could not start. */
  stream: ResolvedStream | null
  playing: boolean
  /** The scrubbable window, in media seconds. */
  dvr: { start: number; end: number; current: number }
  muted: boolean
  levels: QualityLevel[]
  activeLevel: number
  /** The quality asked for. Null lets the player choose. */
  pinnedLabel: string | null
  favourite: boolean
  chatShown: boolean
  /** Disconnected, not merely hidden. */
  chatClosed: boolean
  chatSync: boolean
  emotesOn: boolean
  onLeave: () => void
  onPlayPause: () => void
  onSeek: (delta: number) => void
  onSeekTo: (time: number) => void
  onJumpLive: () => void
  onToggleMute: () => void
  onPickQuality: (label: string | null) => void
  onFavourite: () => void
  onToggleChat: () => void
  onChatConnection: () => void
  onToggleSync: () => void
  onToggleEmotes: () => void
}
