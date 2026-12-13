import { useState } from 'react'
import type { Brief, Confidence, Insight, Outlook, PostingRef } from '../types'

const OUTLOOK_COLOR: Record<Outlook, string> = {
  Favourable: 'text-good border-good',
  Competitive: 'text-warn border-warn',
  'Hard to fill': 'text-bad border-bad',
}
const CONF_COLOR: Record<Confidence, string> = {
  High: 'text-good',
  Medium: 'text-warn',
  Low: 'text-faint',
}

const fmt = (n: number | null, cur: string) =>
  n == null ? '—' : new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n)

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

function InsightRow({ ins, n, postings }: { ins: Insight; n: number; postings: Record<string, PostingRef> }) {
  const [open, setOpen] = useState(false)
  const refs = ins.evidence_ids.map((id) => [id, postings[id]] as const).filter(([, p]) => p)
  return (
    <li className={`border-t border-line ${open ? 'bg-mark/15' : ''}`}>
      <button
        type="button"
        aria-expanded={open}
        disabled={!refs.length}
        onClick={() => setOpen(!open)}
        className="group grid w-full grid-cols-[1.5rem_1fr] gap-x-3 py-4 text-left disabled:cursor-default sm:grid-cols-[1.5rem_1fr_auto]"
      >
        <span className="pt-0.5 font-display text-sm font-semibold text-faint tabular-nums">{n}</span>
        <span className="leading-relaxed">{ins.text}</span>
        <span className="col-start-2 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:col-start-3 sm:mt-0.5 sm:justify-end">
          <span className={`font-bold ${CONF_COLOR[ins.confidence]}`}>{ins.confidence} confidence</span>
          <span className="tabular-nums">{ins.posting_count} postings</span>
          {refs.length > 0 && (
            <span className="font-semibold text-accent underline underline-offset-4 group-hover:text-ink">
              {open ? 'Hide sources' : 'Show sources'}
            </span>
          )}
        </span>
      </button>
      {open && refs.length > 0 && (
        <ul className="mb-4 ml-9 space-y-1.5 border-l border-line pl-4 text-sm">
          <li className="text-xs text-muted">
            Showing {Math.min(15, refs.length)} of {ins.posting_count} postings. Basis: {ins.basis}
          </li>
          {refs.slice(0, 15).map(([id, p]) => (
            <li key={id}>
              <a href={p!.url} target="_blank" rel="noreferrer" className="font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent">
                {p!.title}
              </a>
              <span className="text-muted">, {p!.company}, {p!.location}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

interface Props {
  brief: Brief
  markdown: string
  postings: Record<string, PostingRef>
}

export function BriefView({ brief, markdown, postings }: Props) {
  const { recommendations: rec, hiring_outlook: o, run_notes: rn } = brief
  const band = rec.salary_band
  return (
    <article className="fade-up rounded-md border border-line bg-surface p-5 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="label">Market brief</p>
        <div className="flex gap-4 text-sm">
          <button
            onClick={() => download('brief.json', JSON.stringify({ ...brief, sources: postings }, null, 2), 'application/json')}
            className="font-semibold text-accent underline underline-offset-4 hover:text-ink"
          >
            Download JSON
          </button>
          <button
            onClick={() => download('brief.md', markdown, 'text/markdown')}
            className="font-semibold text-accent underline underline-offset-4 hover:text-ink"
          >
            Download Markdown
          </button>
        </div>
      </div>
      <h2 className="condensed mt-2 text-4xl leading-[1.05] font-bold text-balance sm:text-5xl">
        <span className="mark mark-sweep">{brief.role}</span>
        <span className="mt-1 block text-2xl font-medium text-muted sm:text-3xl">{brief.location}</span>
      </h2>
      <p className="mt-4 max-w-prose text-lg leading-relaxed">{brief.summary}</p>

      <div className={`mt-6 border-l-4 pl-4 ${OUTLOOK_COLOR[o.label]}`}>
        <p className="condensed text-2xl font-bold">{o.label}</p>
        <div className="mt-1.5 flex items-center gap-2" role="img" aria-label={`Hiring outlook ${o.score} out of 5`}>
          {[1, 2, 3, 4, 5].map((k) => (
            <span key={k} className={`h-2 w-7 rounded-full ${k <= o.score ? 'bg-current' : 'bg-line'}`} />
          ))}
          <span className="text-xs text-muted tabular-nums">{o.score} of 5</span>
        </div>
        <p className="mt-2 max-w-prose text-sm text-ink">{o.reason}</p>
      </div>

      <dl className="mt-8 grid border-y border-line sm:grid-cols-3 sm:divide-x sm:divide-line">
        <Stat label="Postings analysed" value={String(rn.postings_analysed)} sub={`of ${rn.postings_fetched} fetched`} />
        <Stat
          label={`Median pay, ${band.currency}/yr`}
          value={fmt(band.median, band.currency)}
          sub={band.median ? `${fmt(band.p25, band.currency)} to ${fmt(band.p75, band.currency)}, from ${band.disclosed_count} disclosed` : band.note}
          warning={band.median && band.note ? band.note : undefined}
        />
        <Stat label="Suggested title" value={rec.job_title} serif />
      </dl>

      <section className="mt-8">
        <h3 className="label">Lead the job description with</h3>
        <p className="mt-2 leading-relaxed">
          {rec.top_skills.length ? null : <span className="text-faint">Not enough skill data.</span>}
        </p>
        {rec.top_skills.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {rec.top_skills.map((s) => (
              <li key={s} className="rounded-sm bg-mark/60 px-2 py-0.5 font-display text-sm font-semibold">{s}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h3 className="label">Findings</h3>
        <ol className="mt-2 border-b border-line">
          {brief.insights.map((ins, i) => (
            <InsightRow key={i} n={i + 1} ins={ins} postings={postings} />
          ))}
        </ol>
      </section>

      <details className="group mt-8 text-sm">
        <summary className="label cursor-pointer list-none hover:text-ink">
          <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span> How this brief was made
        </summary>
        <div className="mt-4 grid gap-5 border-l border-line pl-4 sm:grid-cols-2">
          {rn.questions_and_answers.length > 0 && (
            <Notes title="Clarifying questions" items={rn.questions_and_answers.map((q) => `${q.question}: ${q.answer}`)} />
          )}
          <Notes
            title="Search"
            items={[
              `Titles: ${(rn.search_plan.title_variants ?? []).join(', ')}`,
              `Where: ${rn.search_plan.location || 'whole country'} (${(rn.search_plan.country_code ?? '').toUpperCase()}), last ${rn.search_plan.max_days_old} days`,
              ...rn.broaden_steps.map((s) => `Broadened: ${s}`),
            ]}
          />
          <Notes title="Salary audit" items={Object.entries(rn.salary_audit).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)} />
          <Notes title="Assumptions" items={rn.assumptions} />
          <Notes title="API issues" items={rn.api_errors} />
          <Notes title="Model notes" items={[...rn.llm_notes, `Ungrounded skills dropped: ${rn.skills_dropped_ungrounded}`]} />
        </div>
      </details>
    </article>
  )
}

function Stat({ label, value, sub, serif, warning }: { label: string; value: string; sub?: string; serif?: boolean; warning?: string }) {
  return (
    <div className="border-t border-line py-4 first:border-t-0 sm:border-t-0 sm:px-5 sm:first:pl-0">
      <dt className="label">{label}</dt>
      <dd
        className={`mt-1 ${serif ? 'font-display text-lg leading-snug font-semibold text-balance' : 'condensed truncate text-3xl font-bold tabular-nums'} ${warning ? 'text-faint line-through decoration-bad/60' : ''}`}
        title={value}
      >
        {value}
      </dd>
      {sub && <dd className="mt-1 text-xs text-muted">{sub}</dd>}
      {warning && <dd className="mt-1 text-xs text-bad">{warning}</dd>}
    </div>
  )
}

function Notes({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <div className="label">{title}</div>
      <ul className="mt-1.5 space-y-1 text-muted">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  )
}
