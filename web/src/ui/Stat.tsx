import type { ReactNode } from 'react'
import { cx } from './cx'

interface Props {
  label: string
  value: ReactNode
  detail?: ReactNode
  /** When set, the value is shown as unreliable and this text explains why. */
  warning?: string
}

/** A figure with its label. Hierarchy comes from type size, not a box. Use inside <dl>. */
export function Stat({ label, value, detail, warning }: Props) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={cx('mt-1 text-2xl leading-tight font-semibold tracking-[-0.015em] tabular text-ink', warning && 'text-faint line-through decoration-bad/50')}>
        {value}
      </dd>
      {detail && <dd className="mt-1 text-sm text-muted tabular">{detail}</dd>}
      {warning && <dd className="mt-1.5 max-w-[40ch] text-sm leading-snug text-bad">{warning}</dd>}
    </div>
  )
}
