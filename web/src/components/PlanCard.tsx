import { useState } from 'react'
import type { SearchPlan } from '../types'

interface Props {
  plan: SearchPlan
  busy: boolean
  onApprove: (edits: Partial<SearchPlan> | true) => void
}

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
    <div className="fade-up rounded-2xl border border-brand-100 bg-brand-50/50 p-5 shadow-sm">
      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-brand-700">
        Paused · review the search plan
      </span>
      {plan.rationale && <p className="mt-2 text-slate-600">{plan.rationale}</p>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="text-sm font-medium text-ink">Job titles to search (comma-separated)</span>
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-brand-500"
            value={variants}
            disabled={busy}
            onChange={(e) => setVariants(e.target.value)}
          />
        </label>
        <label>
          <span className="text-sm font-medium text-ink">Location</span>
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-brand-500"
            value={location}
            placeholder="Whole country"
            disabled={busy}
            onChange={(e) => setLocation(e.target.value)}
          />
          <span className="mt-1 block text-xs text-slate-500">Country: {plan.country_code.toUpperCase() || 'unknown'}</span>
        </label>
        <label>
          <span className="text-sm font-medium text-ink">Posted within the last {days} days</span>
          <input
            type="range"
            min={7}
            max={90}
            value={days}
            disabled={busy}
            onChange={(e) => setDays(Number(e.target.value))}
            className="mt-3 w-full accent-brand-600"
          />
        </label>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={approve}
        className="mt-5 rounded-xl bg-brand-600 px-5 py-2.5 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
      >
        Approve & fetch postings
      </button>
    </div>
  )
}
