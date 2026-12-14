import { cx } from './cx'

export type Confidence = 'High' | 'Medium' | 'Low'
const DOT: Record<Confidence, string> = { High: 'bg-good', Medium: 'bg-warn', Low: 'bg-faint' }

/** "High confidence" etc., with a colour dot that never carries the meaning alone. */
export function ConfidenceTag({ level, className }: { level: Confidence; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-sm text-muted', className)}>
      <span aria-hidden className={cx('h-2 w-2 rounded-full', DOT[level])} />
      {level} confidence
    </span>
  )
}
