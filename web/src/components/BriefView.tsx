import { useState } from 'react'
import type { Brief, Insight, Outlook, PostingRef } from '../types'
import { ConfidenceTag, Icon, Meter, Panel, Section, Stat, TextButton, TextLink, cx } from '../ui'

/** Outlook score runs 0–5 where higher means harder to fill (scout/outlook.py). */
const OUTLOOK_TONE: Record<Outlook, 'good' | 'warn' | 'bad'> = {
  Favourable: 'good',
  Competitive: 'warn',
  'Hard to fill': 'bad',
}
const OUTLOOK_TEXT: Record<Outlook, string> = {
  Favourable: 'text-good',
  Competitive: 'text-warn',
  'Hard to fill': 'text-bad',
}

/** Format pay the way readers of that currency expect (INR uses lakh grouping: ₹15,75,000). */
const LOCALE: Record<string, string> = {
  INR: 'en-IN', GBP: 'en-GB', USD: 'en-US', CAD: 'en-CA', AUD: 'en-AU', NZD: 'en-NZ', SGD: 'en-SG',
  ZAR: 'en-ZA', EUR: 'en-IE', CHF: 'de-CH', PLN: 'pl-PL', BRL: 'pt-BR', MXN: 'es-MX',
}
const money = (n: number | null, cur: string) =>
  n == null ? '—' : new Intl.NumberFormat(LOCALE[cur], { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n)

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

const PAGE = 15

function Finding({ ins, postings }: { ins: Insight; postings: Record<string, PostingRef> }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const refs = ins.evidence_ids.flatMap((id) => (postings[id] ? [[id, postings[id]] as const] : []))
  const listId = `src-${ins.evidence_ids[0] ?? ins.text.slice(0, 12)}`
  return (
    <li className="border-t border-line py-4 first:border-t-0 first:pt-0">
      <p className="max-w-[70ch] text-base leading-relaxed text-ink">{ins.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
        <ConfidenceTag level={ins.confidence} />
        <span className="text-sm text-muted tabular">
          {ins.posting_count} {ins.posting_count === 1 ? 'posting' : 'postings'}
        </span>
        {refs.length > 0 && (
          <TextButton className="text-sm" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
            {open ? 'Hide sources' : 'Show sources'}
            <Icon name="chevron" size={14} className={cx('transition-transform duration-150', open ? '-rotate-90' : 'rotate-90')} />
          </TextButton>
        )}
      </div>
      {open && (
        <div id={listId} className="enter mt-3 rounded-sm bg-subtle px-4 py-3">
          <p className="text-xs text-muted">
            {refs.length < ins.posting_count
              ? `${refs.length} of ${ins.posting_count} postings have a link. `
              : `${refs.length} ${refs.length === 1 ? 'posting' : 'postings'}. `}
            Basis: {ins.basis}
          </p>
          <ul className="mt-2 max-h-96 space-y-1.5 overflow-y-auto pr-2 text-sm" tabIndex={0} aria-label="Source postings">
            {refs.slice(0, limit).map(([id, p]) => (
              <li key={id}>
                <TextLink href={p.url}>{p.title}</TextLink>
                <span className="text-muted">
                  {' '}
                  · {p.company}, {p.location}
                </span>
              </li>
            ))}
          </ul>
          {refs.length > limit && (
            <TextButton className="mt-3 text-sm" onClick={() => setLimit(refs.length)}>
              Show all {refs.length}
            </TextButton>
          )}
        </div>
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
  const unreliablePay = band.median != null && band.note ? band.note : undefined

  return (
    <Panel
      as="article"
      className="enter"
      title={
        <>
          {brief.role}
          <span className="block text-lg font-normal tracking-normal text-muted">{brief.location}</span>
        </>
      }
      actions={
        <>
          <TextButton className="text-sm" onClick={() => download('brief.md', markdown, 'text/markdown')}>
            <Icon name="download" size={15} /> Markdown
          </TextButton>
          <TextButton
            className="text-sm"
            onClick={() => download('brief.json', JSON.stringify({ ...brief, sources: postings }, null, 2), 'application/json')}
          >
            <Icon name="download" size={15} /> JSON
          </TextButton>
        </>
      }
    >
      <p className="max-w-[68ch] text-lg leading-relaxed text-ink">{brief.summary}</p>

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-sm bg-subtle px-4 py-3">
        <p className={cx('text-base font-semibold', OUTLOOK_TEXT[o.label])}>{o.label}</p>
        <Meter value={o.score} label="Hiring difficulty" tone={OUTLOOK_TONE[o.label]} />
        <p className="text-sm text-muted tabular">Hiring difficulty {o.score} of 5</p>
        <p className="w-full max-w-[70ch] text-sm leading-relaxed text-ink">{o.reason}</p>
      </div>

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
          warning={unreliablePay}
        />
        <Stat label="Suggested job title" value={<span className="text-lg leading-snug">{rec.job_title}</span>} />
      </dl>

      <div className="mt-8 space-y-8">
        <Section title="Skills and credentials to lead the job ad with">
          {rec.top_skills.length ? (
            <ol className="flex flex-wrap gap-x-6 gap-y-2 text-base">
              {rec.top_skills.map((s, i) => (
                <li key={s} className="flex items-baseline gap-2">
                  <span className="text-sm text-faint tabular">{i + 1}</span>
                  <span className="font-medium text-ink">{s}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Not enough skill data in these postings.</p>
          )}
        </Section>

        <Section title="Findings" aside={`${brief.insights.length} from ${rn.postings_analysed} postings`}>
          <ul>
            {brief.insights.map((ins, i) => (
              <Finding key={i} ins={ins} postings={postings} />
            ))}
          </ul>
        </Section>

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
      </div>
    </Panel>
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
