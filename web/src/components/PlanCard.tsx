import { useState } from 'react'
import type { SearchPlan } from '../types'

interface Props {
  plan: SearchPlan
  busy: boolean
  onApprove: (edits: Partial<SearchPlan> | true) => void
}

const field = 'mt-1 w-full border-b border-line bg-transparent py-1.5 focus:border-accent focus:outline-none'

export function PlanCard({ plan, busy, onApprove }: Props) {
  const [variants, setVariants] = useState(plan.title_variants.join(', '))
  const [location, setLocation] = useState(plan.location)
  const [days, setDays] = useState(plan.max_days_old)

  const approve = () => {
    const edit: Partial<SearchPlan> = {}
    const v = variants.split(',').map((s) => s.trim()).filter(Boolean)
    if (v.join('|') !== plan.title_variants.join('|') && v.length) edit.title_variants = v
    if (location.trim() !== plan.location) edit.location = location.trim()
    if (days !== plan.max_days_old) edit.max_days_old = days
    onApprove(Object.keys(edit).length ? edit : true)
  }

  return (
    <section className="fade-up rounded-md border border-line border-t-4 border-t-mark bg-surface p-5 sm:p-6">
      <h2 className="condensed text-2xl font-bold">Check the search before any postings are fetched</h2>
      {plan.rationale && <p className="mt-2 max-w-prose leading-relaxed text-muted">{plan.rationale}</p>}
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="label">Job titles, comma-separated</span>
          <input className={field} value={variants} disabled={busy} onChange={(e) => setVariants(e.target.value)} />
        </label>
        <label>
          <span className="label">Location</span>
          <input
            className={field}
            value={location}
            placeholder="whole country"
            disabled={busy}
            onChange={(e) => setLocation(e.target.value)}
          />
          <span className="mt-1 block text-xs text-muted">Country: {plan.country_code.toUpperCase() || '?'}</span>
        </label>
        <label>
          <span className="label">
            Posted in the last <span className="text-ink tabular-nums">{days}</span> days
          </span>
          <input
            type="range"
            min={7}
            max={90}
            value={days}
            disabled={busy}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-3 w-full accent-accent"
          />
        </label>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={approve}
        className="mt-6 w-full rounded bg-accent px-5 py-3 font-display font-semibold text-white transition-colors hover:bg-ink disabled:bg-line disabled:text-muted sm:w-auto"
      >
        Approve and fetch postings
      </button>
    </section>
  )
}
