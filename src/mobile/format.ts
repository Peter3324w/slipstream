const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

/** 6512 as 6.5K, to fit beside the clock on a phone. */
export const compactCount = (n: number): string => compact.format(n)
