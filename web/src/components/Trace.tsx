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

export function Trace({ steps, running }: Props) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Agent trace</h3>
      {steps.length === 0 && !running && <p className="mt-3 text-sm text-slate-400">Steps appear here as the graph runs.</p>}
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="fade-up flex gap-2 text-sm">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.node === 'broaden' ? 'bg-amber-500' : 'bg-emerald-500'}`} />
            <div>
              <div className="font-medium text-slate-700">
                {LABELS[s.node] ?? s.node} <code className="ml-1 text-xs font-normal text-slate-400">{s.node}</code>
              </div>
              {s.detail && <div className="text-xs text-slate-500">{s.detail}</div>}
            </div>
          </li>
        ))}
        {running && (
          <li className="flex items-center gap-2 text-sm text-slate-500">
            <span className="h-2 w-2 animate-ping rounded-full bg-brand-500" /> working…
          </li>
        )}
      </ol>
    </div>
  )
}
