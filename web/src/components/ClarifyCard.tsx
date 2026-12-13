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
    <section className="fade-up rounded-md border border-line border-t-4 border-t-mark bg-surface p-5 sm:p-6">
      <h2 className="condensed text-2xl font-bold">The agent needs an answer before it searches</h2>
      <p className="mt-2 max-w-prose leading-relaxed text-muted">{reason}</p>
      <div className="mt-6 space-y-6">
        {questions.map((q, qi) => (
          <fieldset key={q.question}>
            <legend className="mb-3 font-display text-lg font-semibold">
              <span className="mr-2 text-faint tabular-nums">{qi + 1}.</span>
              {q.question}
            </legend>
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt) => {
                const on = answers[q.question] === opt && !custom[q.question]
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={on}
                    disabled={busy}
                    onClick={() => {
                      setAnswers({ ...answers, [q.question]: opt })
                      setCustom({ ...custom, [q.question]: '' })
                    }}
                    className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                      on ? 'border-ink bg-mark text-ink font-bold' : 'border-line text-ink hover:border-accent'
                    }`}
                  >
                    {opt}
                  </button>
                )
              })}
            </div>
            <input
              aria-label={`Your own answer: ${q.question}`}
              className="mt-3 w-full max-w-sm border-b border-line bg-transparent py-1.5 text-sm placeholder:text-faint focus:border-accent focus:outline-none"
              placeholder="or write your own answer"
              value={custom[q.question] ?? ''}
              disabled={busy}
              onChange={(e) => setCustom({ ...custom, [q.question]: e.target.value })}
            />
          </fieldset>
        ))}
      </div>
      <button
        type="button"
        disabled={busy || !complete}
        onClick={() => onAnswer(final)}
        className="mt-6 w-full rounded bg-accent px-5 py-3 font-display font-semibold text-white transition-colors hover:bg-ink disabled:bg-line disabled:text-muted sm:w-auto"
      >
        Continue the run
      </button>
    </section>
  )
}
