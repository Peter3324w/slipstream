import type { ResolvedStream } from '@shared/types'
import { vodAge } from '../lib/appHelpers'

/** The phone app's one-line header over the picture: live or VOD, who, and what. */
export function NowPlaying({ stream }: { stream: ResolvedStream }): React.JSX.Element {
  return (
    <header className="now-playing">
      {stream.kind === 'vod' ? (
        <span className="vod-dot" title={vodAge(stream.video?.recordedAt)}>
          vod
        </span>
      ) : (
        <span className="live-dot">live</span>
      )}
      <span className="who" title={stream.channel.author}>{stream.channel.author}</span>
      <span className="what" title={stream.channel.title ?? undefined}>
        {stream.channel.category ? `${stream.channel.category} - ` : ''}
        {stream.channel.title}
      </span>
    </header>
  )
}
