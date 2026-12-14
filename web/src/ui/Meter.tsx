import { cx } from './cx'

type Tone = 'good' | 'warn' | 'bad' | 'neutral'
const FILL: Record<Tone, string> = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', neutral: 'bg-ink' }

interface Props {
  value: number
  max?: number
  /** What the scale measures, read by screen readers, e.g. "Hiring difficulty". */
  label: string
  tone?: Tone
  className?: string
}

/** A short segmented scale. Filled segments = value. Exposed to assistive tech as a meter. */
export function Meter({ value, max = 5, label, tone = 'neutral', className }: Props) {
  const v = Math.max(0, Math.min(max, value))
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={v}
      aria-valuetext={`${v} of ${max}`}
      className={cx('flex items-center gap-1', className)}
    >
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cx('h-1.5 w-6 rounded-full', i < v ? FILL[tone] : 'bg-line')} />
      ))}
    </div>
  )
}
