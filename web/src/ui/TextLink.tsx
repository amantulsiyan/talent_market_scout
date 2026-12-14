import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react'
import { cx } from './cx'

const base = 'inline-flex items-center gap-1 font-medium text-accent underline decoration-accent/30 underline-offset-[3px] hover:decoration-accent'

/** Inline action styled as a link (for downloads, toggles). */
export function TextButton({ className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cx(base, className)} {...rest} />
}

/** Real navigation link. External links open in a new tab. */
export function TextLink({ className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a target="_blank" rel="noreferrer" className={cx(base, className)} {...rest} />
}
