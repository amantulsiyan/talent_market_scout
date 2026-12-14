import type { ReactNode } from 'react'
import { cx } from './cx'

/** A titled block inside a Panel. Separated by a hairline, more space above the title than below. */
export function Section({ title, aside, className, children }: { title: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx('border-t border-line pt-6', className)}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h3 className="text-lg font-semibold text-ink">{title}</h3>
        {aside && <div className="text-sm text-muted">{aside}</div>}
      </div>
      {children}
    </section>
  )
}
