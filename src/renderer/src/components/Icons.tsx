interface P {
  size?: number
}

const base = (size: number): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
})

export const Smile = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 14a4.5 4.5 0 0 0 8 0M8.5 8.5h.01M15.5 8.5h.01" />
  </svg>
)

export const User = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
  </svg>
)

export const Play = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)} fill="currentColor" stroke="none">
    <path d="M7 4.5v15l12-7.5z" />
  </svg>
)

export const Heart = ({ size = 16, filled = false }: P & { filled?: boolean }): React.JSX.Element => (
  <svg {...base(size)} fill={filled ? 'currentColor' : 'none'}>
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />
  </svg>
)

export const Pause = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)} fill="currentColor" stroke="none">
    <rect x="6.5" y="4.5" width="4" height="15" rx="1.2" />
    <rect x="13.5" y="4.5" width="4" height="15" rx="1.2" />
  </svg>
)

export const Stop = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)} fill="currentColor" stroke="none">
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </svg>
)

export const Clock = ({ size = 14 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 7.5V12l3 2" />
  </svg>
)

export const Volume = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z" fill="currentColor" stroke="none" />
    <path d="M15.8 9a4 4 0 0 1 0 6" />
    <path d="M18.4 6.6a7.5 7.5 0 0 1 0 10.8" />
  </svg>
)

export const VolumeOff = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4z" fill="currentColor" stroke="none" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </svg>
)

export const Gauge = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 18a8 8 0 1 1 16 0" />
    <path d="M12 18l4-5" />
  </svg>
)

export const ChatBubble = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M4.5 5.5h15v10h-8l-4 3.5v-3.5h-3z" />
  </svg>
)

/** Theatre mode: a wide picture with the side column folded away. */
/** A question mark in a circle: help, on Peter's Cave. */
export const Help = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01" />
  </svg>
)

/** Opens outside the app, in the browser. */
export const External = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
  </svg>
)

/** A speech bubble with lines: feedback. */
export const Feedback = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M20 15.5a2 2 0 0 1-2 2H8l-4 3.5V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2Z" />
    <path d="M8 9h8M8 12.5h5" />
  </svg>
)

/** A door with an arrow leaving it: sign out. */
export const SignOut = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" />
  </svg>
)

export const Close = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

export const Plus = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const Grid = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <rect x="3" y="4" width="8" height="7" rx="1.5" />
    <rect x="13" y="4" width="8" height="7" rx="1.5" />
    <rect x="3" y="13" width="8" height="7" rx="1.5" />
    <rect x="13" y="13" width="8" height="7" rx="1.5" />
  </svg>
)

export const Theatre = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M16 5v14" />
  </svg>
)

export const Viewers = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20a7 7 0 0 1 14 0" />
  </svg>
)

export const Layers = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 3.5l8 4.5-8 4.5-8-4.5z" />
    <path d="M4 13l8 4.5 8-4.5" />
  </svg>
)

export const Satellite = ({ size = 22 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M4 20a9 9 0 0 1 9-9M4 20a15 15 0 0 1 15-15" />
    <circle cx="5" cy="19" r="1.4" fill="currentColor" stroke="none" />
  </svg>
)

export const Alert = ({ size = 22 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5v5.5M12 16.3v.2" />
  </svg>
)

export const Power = ({ size = 14 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 4.5v7" />
    <path d="M7.5 7a6.5 6.5 0 1 0 9 0" />
  </svg>
)

export const Star = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M12 4.2l2.4 4.9 5.4.8-3.9 3.8.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.9-3.8 5.4-.8z" />
  </svg>
)

export const Rail = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <rect x="4" y="5" width="16" height="14" rx="2" />
    <path d="M10 5v14" />
  </svg>
)

export const ChevronLeft = ({ size = 14 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M14.5 6l-6 6 6 6" />
  </svg>
)

export const ChevronRight = ({ size = 14 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M9.5 6l6 6-6 6" />
  </svg>
)

/* Two overlapping circles — iconsax's Colorfilter, which is the glyph PlayTime's
   theme menu wears. Drawn here rather than pulling in the icon package for one
   shape; the full swap is its own job. */
export const Palette = ({ size = 16 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <circle cx="9.2" cy="9.2" r="5.4" />
    <circle cx="14.8" cy="14.8" r="5.4" />
  </svg>
)

export const Tick = ({ size = 13 }: P): React.JSX.Element => (
  <svg {...base(size)}>
    <path d="M5 12.5l4.4 4.4L19 7.4" />
  </svg>
)
