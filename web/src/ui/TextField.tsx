import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cx } from './cx'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: ReactNode
  hint?: ReactNode
  /** Visually hide the label but keep it for screen readers. */
  hideLabel?: boolean
  size?: 'md' | 'lg'
}

/** Labelled text input with an optional hint line. */
export const TextField = forwardRef<HTMLInputElement, Props>(function TextField(
  { label, hint, hideLabel, size = 'md', className, id, ...rest },
  ref,
) {
  const auto = useId()
  const inputId = id ?? auto
  const hintId = hint ? `${inputId}-hint` : undefined
  return (
    <div className={className}>
      <label htmlFor={inputId} className={cx('mb-1.5 block text-sm font-medium text-ink', hideLabel && 'sr-only')}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-describedby={hintId}
        className={cx(
          'w-full rounded-sm border border-line-strong bg-surface px-3 text-ink placeholder:text-faint',
          'transition-colors duration-150 hover:border-muted focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0',
          'disabled:bg-subtle disabled:text-muted',
          size === 'lg' ? 'h-12 text-lg' : 'h-10 text-base',
        )}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  )
})
