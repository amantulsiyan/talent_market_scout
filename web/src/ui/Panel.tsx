import type { ReactNode } from 'react'
import { cx } from './cx'

interface Props {
  title?: ReactNode
  description?: ReactNode
  /** Right side of the header: downloads, secondary actions. */
  actions?: ReactNode
  /** "attention" marks a step that is waiting on the user. */
  tone?: 'default' | 'attention'
  /** Small status line above the title, e.g. "Waiting for you". */
  status?: ReactNode
  footer?: ReactNode
  className?: string
  children?: ReactNode
  as?: 'section' | 'article'
}

/** The single surface container. One border, one radius, no shadows, never nested. */
export function Panel({ title, description, actions, tone = 'default', status, footer, className, children, as: Tag = 'section' }: Props) {
  return (
    <Tag
      className={cx(
        'rounded-md border bg-surface',
        tone === 'attention' ? 'border-accent ring-4 ring-accent-weak' : 'border-line',
        className,
      )}
    >
      {(title || actions || status) && (
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <div className="min-w-0">
            {status && <p className="mb-1 text-sm font-semibold text-accent">{status}</p>}
            {title && <h2 className="text-xl leading-tight font-semibold tracking-[-0.01em] text-balance text-ink">{title}</h2>}
            {description && <p className="mt-2 max-w-[65ch] text-base leading-relaxed text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-4">{actions}</div>}
        </header>
      )}
      <div className="px-5 pt-5 pb-5 sm:px-7 sm:pb-7">{children}</div>
      {footer && <footer className="border-t border-line px-5 py-4 sm:px-7">{footer}</footer>}
    </Tag>
  )
}
