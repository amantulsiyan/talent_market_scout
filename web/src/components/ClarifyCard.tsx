import { useState } from 'react'
import type { ClarifyQuestion } from '../types'

interface Props {
  reason: string
  questions: ClarifyQuestion[]
  busy: boolean
  onAnswer: (answers: Record<string, string>) => void
}

export function ClarifyCard({ reason, questions, busy, onAnswer }: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [custom, setCustom] = useState<Record<string, string>>({})
  const final = Object.fromEntries(questions.map((q) => [q.question, (custom[q.question] || answers[q.question] || '').trim()]))
  const complete = questions.every((q) => final[q.question])

  return (
    <div className="fade-up rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
          Paused · needs your input
        </span>
      </div>
      <p className="mt-2 text-slate-700">{reason}</p>
      <div className="mt-4 space-y-5">
        {questions.map((q) => (
          <fieldset key={q.question}>
            <legend className="mb-2 font-medium text-ink">{q.question}</legend>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt) => {
                const on = answers[q.question] === opt && !custom[q.question]
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setAnswers({ ...answers, [q.question]: opt })
                      setCustom({ ...custom, [q.question]: '' })
                    }}
                    className={`rounded-full border px-3 py-1.5 text-sm transition ${
                      on
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-brand-500'
                    }`}
                  >
                    {opt}
                  </button>
                )
              })}
              <input
                className="min-w-40 flex-1 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500"
                placeholder="Or type your own answer"
                value={custom[q.question] ?? ''}
                disabled={busy}
                onChange={(e) => setCustom({ ...custom, [q.question]: e.target.value })}
              />
            </div>
          </fieldset>
        ))}
      </div>
      <button
        type="button"
        disabled={busy || !complete}
        onClick={() => onAnswer(final)}
        className="mt-5 rounded-xl bg-brand-600 px-5 py-2.5 font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Continue
      </button>
    </div>
  )
}
