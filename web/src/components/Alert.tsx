interface Props {
  title: string
  message: string
  tone?: 'error' | 'warning'
  onDismiss?: () => void
}

/** Inline notice for API and configuration errors. */
export function Alert({ title, message, tone = 'error', onDismiss }: Props) {
  const color = tone === 'error' ? 'border-bad text-bad' : 'border-warn text-warn'
  return (
    <div role="alert" className={`fade-up flex items-start gap-4 rounded-r-md border-l-4 bg-surface py-3 pr-3 pl-4 ${color}`}>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-sm break-words text-ink">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 text-xs text-muted underline underline-offset-4 hover:text-ink"
        >
          Dismiss
        </button>
      )}
    </div>
  )
}
