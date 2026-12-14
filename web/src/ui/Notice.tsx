import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

type Tone = 'error' | 'warning' | 'info'
const TONE: Record<Tone, string> = {
  error: 'border-bad/30 bg-[#fdf3f2] text-bad',
  warning: 'border-warn/30 bg-[#fdf7ee] text-warn',
  info: 'border-accent/25 bg-accent-weak text-accent',
}

/** Inline message for errors and warnings. Says what happened and what to do. */
export function Notice({ tone = 'error', title, children, onDismiss }: { tone?: Tone; title: string; children?: ReactNode; onDismiss?: () => void }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('enter flex items-start gap-3 rounded-md border px-4 py-3', TONE[tone])}>
      <Icon name={tone === 'info' ? 'info' : 'alert'} size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-sm break-words text-ink">{children}</div>}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-m-1.5 rounded-sm p-1.5 text-muted hover:text-ink">
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  )
}
