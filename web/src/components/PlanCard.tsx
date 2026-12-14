import { useState } from 'react'
import type { SearchPlan } from '../types'
import { Button, Panel, TextField } from '../ui'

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
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!busy) approve()
      }}
    >
    <Panel
      tone="attention"
      status="Waiting for you"
      title="Review the search"
      description={plan.rationale || 'Check the search before any postings are fetched. Edit anything that looks wrong.'}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">No postings are fetched until you approve.</p>
          <Button type="submit" loading={busy} loadingLabel="Fetching…">
            Approve and fetch postings
          </Button>
        </div>
      }
      className="enter"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          className="sm:col-span-2"
          label="Job titles to search"
          hint="Separate titles with commas"
          value={variants}
          disabled={busy}
          onChange={(e) => setVariants(e.target.value)}
        />
        <TextField
          label="Location"
          hint={`Country: ${plan.country_code.toUpperCase() || 'unknown'}. Leave empty to search the whole country.`}
          placeholder="Whole country"
          value={location}
          disabled={busy}
          onChange={(e) => setLocation(e.target.value)}
        />
        <div>
          <label htmlFor="days" className="mb-1.5 block text-sm font-medium text-ink">
            Posted in the last <span className="tabular">{days}</span> days
          </label>
          <input
            id="days"
            type="range"
            min={7}
            max={90}
            value={days}
            disabled={busy}
            onChange={(e) => setDays(Number(e.target.value))}
            className="h-10 w-full accent-[var(--color-accent)]"
          />
          <p className="mt-1.5 flex justify-between text-xs text-muted tabular">
            <span>7 days</span>
            <span>90 days</span>
          </p>
        </div>
      </div>
    </Panel>
    </form>
  )
}
