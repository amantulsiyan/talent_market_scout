import type { TraceStep } from '../types'

const LABELS: Record<string, string> = {
  intake: 'Read request',
  assess_clarity: 'Check the request is specific',
  clarify: 'Answers received',
  plan_search: 'Plan the search',
  approve_plan: 'Search confirmed',
  fetch_postings: 'Fetch postings',
  dedupe_filter: 'Remove duplicates',
  broaden: 'Broaden the search',
  compute_stats: 'Compute demand and pay',
  analyse_batch: 'Extract skills',
  merge_skills: 'Merge skill names',
  write_brief: 'Write the brief',
  render: 'Finish',
}

export const stepLabel = (node: string) => LABELS[node] ?? node.replace(/_/g, ' ')

const CLARITY_DETAIL: Record<string, string> = { clear: 'specific enough', 'needs clarification': 'needs your input' }

/**
 * Display steps: parallel skill batches (which finish in any order) collapse into one line,
 * and details read in plain words.
 */
export function displaySteps(steps: TraceStep[]): TraceStep[] {
  const out: TraceStep[] = []
  let batches = 0
  let postings = 0
  for (const s of steps) {
    if (s.node === 'analyse_batch') {
      batches += 1
      postings += Number(/from (\d+)/.exec(s.detail)?.[1] ?? 0)
      const line = { node: s.node, detail: `${postings} postings in ${batches} ${batches === 1 ? 'batch' : 'batches'}` }
      const i = out.findIndex((x) => x.node === 'analyse_batch')
      if (i >= 0) out[i] = line
      else out.push(line)
      continue
    }
    out.push({ node: s.node, detail: s.node === 'assess_clarity' ? (CLARITY_DETAIL[s.detail] ?? s.detail) : s.detail })
  }
  return out
}
