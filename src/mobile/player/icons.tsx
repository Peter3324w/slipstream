/** Icons only the phone's player uses, in the same line style as the shared set. */

function Line({ size, children }: { size: number; children: React.ReactNode }): React.JSX.Element {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
}

export const ChevronDown = (): React.JSX.Element => <Line size={26}><path d="m5 9 7 7 7-7" /></Line>

export const Options = (): React.JSX.Element => <Line size={24}>
  <path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.5" /><circle cx="8" cy="17" r="2.5" />
</Line>

/** A round arrow with the number of seconds inside it. */
export function Skip({ back = false }: { back?: boolean }): React.JSX.Element {
  return <svg width="34" height="34" viewBox="0 0 34 34" fill="none" stroke="currentColor"
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g transform={back ? undefined : 'matrix(-1 0 0 1 34 0)'}><path d="M9 9a12 12 0 1 1-4 9M9 3v6h6" /></g>
    <text x="17" y="22" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" stroke="none">10</text>
  </svg>
}

/** Turn the phone: into landscape, or back upright. */
export function Rotate({ landscape }: { landscape: boolean }): React.JSX.Element {
  return <Line size={24}>
    <rect x="8.5" y="5" width="7" height="14" rx="1.5" transform={`rotate(${landscape ? 45 : -45} 12 12)`} />
    <path d="M14 2.5a9.6 9.6 0 0 1 7.4 7.5M21.8 6.4l-.4 3.6-3.4-1.1M10 21.5a9.6 9.6 0 0 1-7.4-7.5M2.2 17.6l.4-3.6 3.4 1.1" />
  </Line>
}
