import { useState } from 'react'
import type { ClarifyQuestion } from '../types'
import { Button, ChoiceGroup, Panel, TextField } from '../ui'

/** Options that only mean "type your own": the text box already covers them. */
const CATCH_ALL = /^(other|others|something else|not sure|none of these)\b/i

interface Props {
  reason: string
  questions: ClarifyQuestion[]
  /** Answers from earlier rounds of this run, shown for context. */
  earlier: { question: string; answer: string }[]
  round: number
  busy: boolean
  onAnswer: (answers: Record<string, string>) => void
}

export function ClarifyCard({ reason, questions, earlier, round, busy, onAnswer }: Props) {
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [custom, setCustom] = useState<Record<string, string>>({})
  const final = Object.fromEntries(questions.map((q) => [q.question, (custom[q.question] || picked[q.question] || '').trim()]))
  const remaining = questions.filter((q) => !final[q.question]).length

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!remaining && !busy) onAnswer(final)
      }}
    >
      <Panel
        tone="attention"
        status={round > 1 ? `Waiting for you · question round ${round}` : 'Waiting for you'}
        title="Answer before the agent searches"
        description={reason}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">{remaining ? `${remaining} of ${questions.length} still to answer` : 'All answered'}</p>
            <Button type="submit" disabled={remaining > 0} loading={busy} loadingLabel="Continuing…">
              Continue
            </Button>
          </div>
        }
        className="enter"
      >
        {earlier.length > 0 && (
          <dl className="mb-6 rounded-sm bg-subtle px-4 py-3 text-sm">
            <dt className="font-semibold text-ink">You already answered</dt>
            {earlier.map((x) => (
              <dd key={x.question} className="mt-1 text-muted">
                {x.question} <span className="font-medium text-ink">{x.answer}</span>
              </dd>
            ))}
          </dl>
        )}
        <div className="space-y-7">
          {questions.map((q) => (
            <div key={q.question}>
              <ChoiceGroup
                legend={q.question}
                options={q.options.filter((o) => !CATCH_ALL.test(o.trim()))}
                value={custom[q.question] ? null : (picked[q.question] ?? null)}
                disabled={busy}
                onChange={(v) => {
                  setPicked({ ...picked, [q.question]: v })
                  setCustom({ ...custom, [q.question]: '' })
                }}
              />
              <TextField
                className="mt-3 max-w-sm"
                label={`Or type your own answer to: ${q.question}`}
                hideLabel
                placeholder="Or type your own answer"
                value={custom[q.question] ?? ''}
                disabled={busy}
                onChange={(e) => setCustom({ ...custom, [q.question]: e.target.value })}
              />
            </div>
          ))}
        </div>
      </Panel>
    </form>
  )
}
