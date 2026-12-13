import { useEffect, useState } from 'react'
import { health, resumeRun, startRun } from './api'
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

export default function App() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [steps, setSteps] = useState<TraceStep[]>([])
  const [pause, setPause] = useState<Pause | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)

  useEffect(() => {
    health()
      .then((h) => !h.ok && setWarning(`Server is missing configuration: ${h.missing.join(', ')}`))
      .catch(() => setWarning('Cannot reach the API server.'))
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

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 font-bold text-white">TS</div>
          <div>
            <h1 className="font-bold text-ink">Talent Market Scout</h1>
            <p className="text-xs text-slate-500">Evidence-backed hiring briefs from live job postings</p>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          {warning && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{warning}</div>}
          <RequestForm busy={busy} paused={!!pause} onSubmit={start} />
          {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
          {pause?.type === 'clarify' && (
            <ClarifyCard key={steps.length} reason={pause.reason} questions={pause.questions} busy={busy} onAnswer={resume} />
          )}
          {pause?.type === 'approve_plan' && <PlanCard key={steps.length} plan={pause.plan} busy={busy} onApprove={resume} />}
          {result && <BriefView brief={result.brief} markdown={result.markdown} postings={result.postings} />}
          {busy && !result && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3 text-slate-600">
                <span className="h-3 w-3 animate-ping rounded-full bg-brand-500" />
                {steps.length ? `Working: ${steps[steps.length - 1].node.replace(/_/g, ' ')} done…` : 'Reading your request…'}
              </div>
              <div className="mt-4 space-y-2">
                {[80, 95, 60].map((w) => (
                  <div key={w} className="h-3 animate-pulse rounded bg-slate-100" style={{ width: `${w}%` }} />
                ))}
              </div>
            </div>
          )}
          {!result && !pause && !busy && steps.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
              Enter a role and location. If it is ambiguous, the agent will pause and ask; then you can review its search
              plan before it fetches real postings.
            </div>
          )}
        </div>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Trace steps={steps} running={busy} />
        </aside>
      </main>
    </div>
  )
}
