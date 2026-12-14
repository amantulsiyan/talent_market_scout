import type { Brief, Outlook } from '../../types'
import { Meter, cx } from '../../ui'

/** Outlook score runs 0–5 where higher means harder to fill (scout/outlook.py). */
const TONE: Record<Outlook, 'good' | 'warn' | 'bad'> = {
  Favourable: 'good',
  Competitive: 'warn',
  'Hard to fill': 'bad',
}
const TEXT: Record<Outlook, string> = {
  Favourable: 'text-good',
  Competitive: 'text-warn',
  'Hard to fill': 'text-bad',
}

export function OutlookBar({ outlook: o }: { outlook: Brief['hiring_outlook'] }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-sm bg-subtle px-4 py-3">
      <p className={cx('text-base font-semibold', TEXT[o.label])}>{o.label}</p>
      <Meter value={o.score} label="Hiring difficulty" tone={TONE[o.label]} />
      <p className="text-sm text-muted tabular">Hiring difficulty {o.score} of 5</p>
      <p className="w-full max-w-[70ch] text-sm leading-relaxed text-ink">{o.reason}</p>
    </div>
  )
}
