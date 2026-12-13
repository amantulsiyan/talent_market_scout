import { useState } from 'react'
import type { Brief, Confidence, Insight, Outlook, PostingRef } from '../types'

const OUTLOOK_STYLE: Record<Outlook, string> = {
  Favourable: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Competitive: 'bg-amber-50 text-amber-800 border-amber-200',
  'Hard to fill': 'bg-rose-50 text-rose-800 border-rose-200',
}
const CONF_STYLE: Record<Confidence, string> = {
  High: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-slate-100 text-slate-600 border-slate-200',
}

const fmt = (n: number | null, cur: string) =>
  n == null ? '—' : new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n)

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

function InsightRow({ ins, postings }: { ins: Insight; postings: Record<string, PostingRef> }) {
  const [open, setOpen] = useState(false)
  const refs = ins.evidence_ids.map((id) => [id, postings[id]] as const).filter(([, p]) => p)
  return (
    <li className="rounded-xl border border-slate-200 bg-white">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 p-4 text-left">
        <span className={`mt-0.5 shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold ${CONF_STYLE[ins.confidence]}`}>
          {ins.confidence}
        </span>
        <span className="flex-1 text-slate-700">{ins.text}</span>
        <span className="shrink-0 text-xs text-slate-400">
          n={ins.posting_count} · {ins.basis} {refs.length > 0 && (open ? '▴' : '▾')}
        </span>
      </button>
      {open && refs.length > 0 && (
        <ul className="space-y-1 border-t border-slate-100 px-4 py-3 text-sm">
          <li className="text-xs uppercase tracking-wide text-slate-400">Evidence: {Math.min(15, refs.length)} of {ins.posting_count} postings</li>
          {refs.slice(0, 15).map(([id, p]) => (
            <li key={id}>
              <a href={p!.url} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                {p!.title}
              </a>
              <span className="text-slate-500"> — {p!.company}, {p!.location}</span>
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
    <div className="fade-up space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Talent market brief</p>
            <h2 className="mt-1 text-2xl font-bold text-ink">
              {brief.role} <span className="font-normal text-slate-400">·</span> {brief.location}
            </h2>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => download('brief.json', JSON.stringify(brief, null, 2), 'application/json')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:border-brand-500"
            >
              JSON
            </button>
            <button
              onClick={() => download('brief.md', markdown, 'text/markdown')}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:border-brand-500"
            >
              Markdown
            </button>
          </div>
        </div>
        <p className="mt-4 leading-relaxed text-slate-700">{brief.summary}</p>
        <div className={`mt-5 rounded-xl border p-4 ${OUTLOOK_STYLE[o.label]}`}>
          <div className="text-xs font-semibold uppercase tracking-wide opacity-70">Hiring outlook · score {o.score}/5</div>
          <div className="mt-1 text-lg font-bold">{o.label}</div>
          <div className="text-sm">{o.reason}</div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Postings analysed" value={String(rn.postings_analysed)} sub={`${rn.postings_fetched} fetched`} />
        <Stat
          label={`Median pay (${band.currency}/yr)`}
          value={fmt(band.median, band.currency)}
          sub={band.median ? `${fmt(band.p25, band.currency)} – ${fmt(band.p75, band.currency)} · ${band.disclosed_count} disclosed` : band.note}
        />
        <Stat label="Suggested job title" value={rec.job_title} />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-ink">Lead the job description with</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {rec.top_skills.length ? (
            rec.top_skills.map((s) => (
              <span key={s} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">
                {s}
              </span>
            ))
          ) : (
            <span className="text-sm text-slate-400">Not enough skill data</span>
          )}
        </div>
      </div>

      <div>
        <h3 className="mb-3 font-semibold text-ink">Insights <span className="text-sm font-normal text-slate-400">click to see the postings behind each one</span></h3>
        <ul className="space-y-2">
          {brief.insights.map((ins, i) => (
            <InsightRow key={i} ins={ins} postings={postings} />
          ))}
        </ul>
      </div>

      <details className="rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-sm">
        <summary className="cursor-pointer font-semibold text-ink">Run notes</summary>
        <div className="mt-4 space-y-3 text-slate-700">
          {rn.questions_and_answers.length > 0 && (
            <Notes title="Clarifying questions" items={rn.questions_and_answers.map((q) => `${q.question} → ${q.answer}`)} />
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
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 truncate text-2xl font-bold text-ink" title={value}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  )
}

function Notes({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  )
}
