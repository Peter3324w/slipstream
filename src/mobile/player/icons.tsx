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
  return <Line size={22}>
    <path d={landscape ? 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5' : 'M9 4H4v5M15 4h5v5M4 15v5h5M20 15v5h-5'} />
  </Line>
}
