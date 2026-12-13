import type { TraceStep } from '../types'

const LABELS: Record<string, string> = {
  intake: 'Read request',
  assess_clarity: 'Check clarity',
  clarify: 'Clarification received',
  plan_search: 'Plan search',
  approve_plan: 'Plan approved',
  fetch_postings: 'Fetch postings',
  dedupe_filter: 'Dedupe & filter',
  broaden: 'Broaden search',
  compute_stats: 'Compute stats',
  analyse_batch: 'Extract skills',
  merge_skills: 'Merge skills',
  write_brief: 'Write brief',
  render: 'Render',
}

interface Props {
  steps: TraceStep[]
  running: boolean
}

/** A plain run log: numbered lines, newest at the bottom. */
export function Trace({ steps, running }: Props) {
  return (
    <section className="border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <h2 className="label">Run log</h2>
      {steps.length === 0 && !running && <p className="mt-3 text-sm text-faint">Nothing yet.</p>}
      <ol className="mt-3 space-y-3 font-mono text-xs" aria-label="Agent progress">
        {steps.map((s, i) => (
          <li key={i} className="fade-up flex gap-3">
            <span className="w-5 shrink-0 text-faint tabular-nums">{String(i + 1).padStart(2, '0')}</span>
            <div className="min-w-0">
              <span className={s.node === 'broaden' ? 'text-warn' : 'text-ink'}>{LABELS[s.node] ?? s.node}</span>
              {s.detail && <div className="mt-0.5 break-words text-muted">{s.detail}</div>}
            </div>
          </li>
        ))}
        {running && (
          <li className="flex gap-3 text-muted" aria-current="step">
            <span className="w-5 shrink-0 tabular-nums">{String(steps.length + 1).padStart(2, '0')}</span>
            <span>
              running<span className="animate-pulse motion-reduce:animate-none">_</span>
            </span>
          </li>
        )}
      </ol>
    </section>
  )
}
