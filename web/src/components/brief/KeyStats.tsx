import type { Brief } from '../../types'
import { Stat } from '../../ui'
import { money } from './format'

export function KeyStats({ brief }: { brief: Brief }) {
  const { recommendations: rec, run_notes: rn } = brief
  const band = rec.salary_band
  return (
    <dl className="mt-7 grid gap-6 sm:grid-cols-3">
      <Stat label="Postings analysed" value={rn.postings_analysed} detail={`of ${rn.postings_fetched} fetched`} />
      <Stat
        label={`Median pay, ${band.currency} per year`}
        value={money(band.median, band.currency)}
        detail={
          band.median != null
            ? `${money(band.p25, band.currency)} to ${money(band.p75, band.currency)}, from ${band.disclosed_count} disclosed`
            : band.note
        }
        // The pay audit's note on a band that doesn't fit the market: shown as a warning.
        warning={band.median != null && band.note ? band.note : undefined}
      />
      <Stat label="Suggested job title" value={<span className="text-lg leading-snug">{rec.job_title}</span>} />
    </dl>
  )
}
