import type { SVGProps } from 'react'

const PATHS = {
  check: 'M4 10.5l3.5 3.5L16 6',
  alert: 'M10 6.5v4.5M10 14h.01M8.6 3.2L2.3 14.5A1.6 1.6 0 003.7 17h12.6a1.6 1.6 0 001.4-2.5L11.4 3.2a1.6 1.6 0 00-2.8 0z',
  info: 'M10 9v5M10 6.5h.01M10 18a8 8 0 100-16 8 8 0 000 16z',
  chevron: 'M7.5 5l5 5-5 5',
  external: 'M11 4h5v5M16 4l-7 7M14 11.5V15a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h3.5',
  download: 'M10 3.5v9M6 9l4 4 4-4M4 16.5h12',
  close: 'M5 5l10 10M15 5L5 15',
} as const

export type IconName = keyof typeof PATHS

/** One stroke icon set (20px grid, 1.6 stroke) so every icon shares weight. */
export function Icon({ name, size = 16, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
