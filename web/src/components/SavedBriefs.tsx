import type { SavedBrief } from '../lib/history'
import { cx } from '../ui'

interface Props {
  items: SavedBrief[]
  current: string | null
  disabled: boolean
  onOpen: (id: string) => void
  onClear: () => void
}

export function SavedBriefs({ items, current, disabled, onOpen, onClear }: Props) {
  const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return (
    <section aria-labelledby="saved" className="rounded-md border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="saved" className="text-sm font-semibold text-ink">
          Recent briefs
        </h2>
        <button type="button" onClick={onClear} className="min-h-8 text-xs text-muted hover:text-ink hover:underline">
          Clear
        </button>
      </div>
      <ul className="-mx-2 mt-1">
        {items.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onOpen(h.id)}
              aria-current={h.id === current || undefined}
              className={cx(
                'w-full rounded-sm px-2 py-2 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60',
                h.id === current ? 'bg-accent-weak' : 'hover:bg-subtle',
              )}
            >
              <span className={cx('block text-sm font-medium', h.id === current ? 'text-accent' : 'text-ink')}>{h.brief.role}</span>
              <span className="block text-xs text-muted">
                {h.brief.location}, {when.format(h.savedAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Saved in this browser only.</p>
    </section>
  )
}
