import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

type Variant = 'primary' | 'secondary' | 'ghost'
type Size = 'md' | 'lg'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-[#2b303a] disabled:bg-line disabled:text-faint',
  secondary: 'border border-line-strong bg-surface text-ink hover:border-ink disabled:text-faint disabled:hover:border-line-strong',
  ghost: 'text-ink hover:bg-subtle disabled:text-faint',
}
const SIZE: Record<Size, string> = {
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  /** Shows a busy label and blocks clicks while work runs. */
  loading?: boolean
  loadingLabel?: string
  icon?: ReactNode
}

/** The one button. Every action in the app uses it, so shape and states stay identical. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingLabel,
  icon,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-sm font-semibold whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {icon}
      {loading ? (loadingLabel ?? children) : children}
    </button>
  )
}
