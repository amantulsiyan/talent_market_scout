import { useEffect, useState } from 'react'
import { health, resumeRun, startRun } from './api'
import { Alert } from './components/Alert'
import { BriefView } from './components/BriefView'
import { ClarifyCard } from './components/ClarifyCard'
import { PlanCard } from './components/PlanCard'
import { RequestForm } from './components/RequestForm'
import { Trace } from './components/Trace'
import type { AgentEvent, Brief, Pause, PostingRef, TraceStep } from './types'

interface Result {
  brief: Brief
  markdown: string
  postings: Record<string, PostingRef>
}

type ApiStatus = 'checking' | 'ok' | 'warn' | 'down'

export default function App() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [steps, setSteps] = useState<TraceStep[]>([])
  const [pause, setPause] = useState<Pause | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [status, setStatus] = useState<ApiStatus>('checking')

  useEffect(() => {
    health()
      .then((h) => {
        setStatus(h.ok ? 'ok' : 'warn')
        if (!h.ok) setWarning(`Server is missing configuration: ${h.missing.join(', ')}`)
      })
      .catch(() => {
        setStatus('down')
        setWarning('Cannot reach the API server.')
      })
  }, [])

  const onEvent = (e: AgentEvent) => {
    if (e.type === 'thread') setThreadId(e.thread_id)
    else if (e.type === 'node') setSteps((s) => [...s, { node: e.node, detail: e.detail }])
    else if (e.type === 'interrupt') setPause(e.payload)
    else if (e.type === 'done') setResult({ brief: e.brief, markdown: e.markdown, postings: e.postings })
    else if (e.type === 'error') setError(e.message)
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    setPause(null)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const start = (request: string, userId: string, autoApprove: boolean) => {
    setSteps([])
    setResult(null)
    setThreadId(null)
    run(() => startRun(request, userId, autoApprove, onEvent))
  }
  const resume = (value: unknown) => threadId && run(() => resumeRun(threadId, value, onEvent))

  const idle = !result && !pause && !busy && steps.length === 0
  const current = steps.length ? steps[steps.length - 1].node.replace(/_/g, ' ') : null

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-baseline justify-between gap-4 px-4 py-4 sm:px-6">
          <p className="condensed text-xl font-bold">
            Talent Market Scout
            <span className="ml-3 hidden font-sans text-sm font-normal tracking-normal text-muted sm:inline">hiring briefs from live job postings</span>
          </p>
          <ApiStatusText status={status} />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-16 sm:px-6 sm:pt-12">
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0 space-y-8">
            {warning && <Alert tone="warning" title="API not ready" message={warning} onDismiss={() => setWarning(null)} />}
            <RequestForm busy={busy} paused={!!pause} onSubmit={start} />
            {error && <Alert title="The run failed" message={error} onDismiss={() => setError(null)} />}
            {pause?.type === 'clarify' && (
              <ClarifyCard key={steps.length} reason={pause.reason} questions={pause.questions} busy={busy} onAnswer={resume} />
            )}
            {pause?.type === 'approve_plan' && <PlanCard key={steps.length} plan={pause.plan} busy={busy} onApprove={resume} />}
            {result && <BriefView brief={result.brief} markdown={result.markdown} postings={result.postings} />}
            {busy && !result && (
              <section aria-live="polite" className="border-t border-line pt-6">
                <p className="text-sm text-muted">
                  {current ? `Finished “${current}”. Working on the next step…` : 'Reading the request…'}
                </p>
                <div className="mt-5 space-y-3" aria-hidden>
                  {[70, 100, 92, 55].map((w, i) => (
                    <div
                      key={i}
                      className="h-2.5 animate-pulse rounded-full bg-line motion-reduce:animate-none"
                      style={{ width: `${w}%` }}
                    />
                  ))}
                </div>
              </section>
            )}
            {idle && (
              <p className="max-w-prose border-t border-line pt-6 text-sm leading-relaxed text-muted">
                The agent searches recent postings for the role, pulls out pay, skills and demand, and cites the postings
                behind each claim. If the request is vague it stops to ask, and you can edit its search before it runs.
              </p>
            )}
          </div>
          <aside className="min-w-0 lg:sticky lg:top-8 lg:self-start">
            <Trace steps={steps} running={busy} />
          </aside>
        </div>
      </main>
    </div>
  )
}

function ApiStatusText({ status }: { status: ApiStatus }) {
  const map = {
    checking: ['text-faint', 'Checking API'],
    ok: ['text-good', 'API ready'],
    warn: ['text-warn', 'API missing config'],
    down: ['text-bad', 'API offline'],
  } as const
  const [color, label] = map[status]
  return (
    <span className={`shrink-0 text-xs font-semibold ${color}`}>
      <span aria-hidden>● </span>
      {label}
    </span>
  )
}
