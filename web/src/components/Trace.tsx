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

/** Run log drawn as a route: one stop per agent step, newest at the bottom. */
export function Trace({ steps, running }: Props) {
  return (
    <section className="border-t border-line pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <h2 className="label">Run log</h2>
      {steps.length === 0 && !running && <p className="mt-3 text-sm text-faint">Nothing yet.</p>}
      <ol className="relative mt-4 space-y-4 text-sm before:absolute before:top-2 before:bottom-2 before:left-[10.5px] before:w-px before:bg-line" aria-label="Agent progress">
        {steps.map((s, i) => (
          <li key={i} className="fade-up relative flex gap-3">
            <span aria-hidden className="mt-0.5 h-[22px] w-[22px] shrink-0 rounded-full border-2 border-accent bg-surface text-center text-[10px] leading-[18px] font-bold text-accent tabular-nums">{i + 1}</span>
            <div className="min-w-0">
              <span className={`font-display font-semibold ${s.node === 'broaden' ? 'text-warn' : 'text-ink'}`}>{LABELS[s.node] ?? s.node}</span>
              {s.detail && <div className="mt-0.5 text-xs break-words text-muted">{s.detail}</div>}
            </div>
          </li>
        ))}
        {running && (
          <li className="relative flex gap-3 text-muted" aria-current="step">
            <span aria-hidden className="mt-0.5 h-[22px] w-[22px] shrink-0 animate-pulse rounded-full border-2 border-ink bg-mark motion-reduce:animate-none" />
            <span>Working…</span>
          </li>
        )}
      </ol>
    </section>
  )
}
