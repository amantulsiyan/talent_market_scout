import type { Brief } from '../../types'
import { Icon } from '../../ui'

/** "How this brief was made": the run notes, in plain words. */
export function RunNotes({ notes: rn }: { notes: Brief['run_notes'] }) {
  return (
    <details className="group border-t border-line pt-6">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <Icon name="chevron" size={16} className="text-muted transition-transform duration-150 group-open:rotate-90" />
        How this brief was made
      </summary>
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <Notes title="Your answers" items={rn.questions_and_answers.map((q) => `${q.question} ${q.answer}`)} />
        <Notes
          title="Search"
          items={[
            `Job titles: ${(rn.search_plan.title_variants ?? []).join(', ')}`,
            `Area: ${rn.search_plan.location || 'whole country'}${rn.search_plan.country_code ? ` (${rn.search_plan.country_code.toUpperCase()})` : ''}`,
            `Postings from the last ${rn.search_plan.max_days_old} days`,
            `${rn.postings_fetched} fetched, ${rn.postings_analysed} kept after removing duplicates and unrelated roles`,
            ...rn.broaden_steps.map((s) => `Broadened: ${s}`),
          ]}
        />
        <Notes title="Pay data" items={payNotes(rn.salary_audit)} />
        <Notes title="Skills" items={skillNotes(rn.llm_notes, rn.skills_dropped_ungrounded)} />
        <Notes title="Assumptions" items={rn.assumptions} />
        <Notes title="Problems during the run" items={[...rn.api_errors, ...otherNotes(rn.llm_notes)]} />
      </div>
    </details>
  )
}

function Notes({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <h4 className="text-sm font-semibold text-ink">{title}</h4>
      <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-muted">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  )
}

const MERGED = 'Skill variants merged: '

function payNotes(a: Record<string, number>): string[] {
  const out = [`${a.disclosed ?? 0} of ${a.total ?? 0} postings stated pay`]
  if (a.predicted_excluded) out.push(`${a.predicted_excluded} left out because the pay was the job board's estimate, not the employer's`)
  const conv = [a.converted_hourly && `${a.converted_hourly} hourly`, a.converted_monthly && `${a.converted_monthly} monthly`].filter(Boolean)
  if (conv.length) out.push(`${conv.join(' and ')} rates converted to yearly pay`)
  return out
}

function skillNotes(notes: string[], dropped: number): string[] {
  const out: string[] = []
  const merged = notes.find((n) => n.startsWith(MERGED))
  if (merged) out.push(...merged.slice(MERGED.length).split(', ').map((m) => `Counted “${m.replace('→', '” as “')}”`))
  if (dropped) out.push(`${dropped} skill ${dropped === 1 ? 'mention' : 'mentions'} ignored because the posting text did not contain them`)
  return out
}

const otherNotes = (notes: string[]) => notes.filter((n) => !n.startsWith(MERGED))
