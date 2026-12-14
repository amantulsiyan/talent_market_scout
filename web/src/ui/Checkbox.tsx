import type { InputHTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

/** Native checkbox with a 40px-tall clickable label. */
export function Checkbox({ label, className, ...rest }: { label: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cx('inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink', className)}>
      <input type="checkbox" className="h-4 w-4 rounded-sm accent-[var(--color-accent)]" {...rest} />
      {label}
    </label>
  )
}
