import { useEffect, useRef, useState } from 'react'
import { health, resumeRun, startRun, warm } from './api'
import { BriefView } from './components/BriefView'
import { ClarifyCard } from './components/ClarifyCard'
import { PlanCard } from './components/PlanCard'
import { RequestForm } from './components/RequestForm'
import { Trace } from './components/Trace'
import { loadHistory, saveHistory, type SavedBrief } from './lib/history'
import { stepLabel } from './lib/steps'
import type { AgentEvent, Pause, TraceStep } from './types'
import { Notice, Skeleton, cx } from './ui'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Bring a panel that needs the user into view and move focus to it. */
function useReveal<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!key || !ref.current) return
    ref.current.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
    ref.current.focus({ preventScroll: true })
  }, [key])
  return ref
}

export default function App() {
  const [threadId, setThreadId] = useState<string | null>(null)
  const [steps, setSteps] = useState<TraceStep[]>([])
  const [pause, setPause] = useState<Pause | null>(null)
  const [answered, setAnswered] = useState<{ question: string; answer: string }[]>([])
  const [rounds, setRounds] = useState(0)
  const [history, setHistory] = useState<SavedBrief[]>(loadHistory)
  const [viewing, setViewing] = useState<string | null>(null)
  const [lastRun, setLastRun] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [waking, setWaking] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    // The free-tier API sleeps when idle; if it hasn't answered in 3 s, say it's waking up.
    const slow = setTimeout(() => setWaking(true), 3000)
    health()
      .then((h) => {
        warm()
        if (!h.ok) setError(`The server is missing configuration: ${h.missing.join(', ')}. Briefs will fail until it is set.`)
      })
      .catch(() => setError('Cannot reach the server. Check that the API is running, then reload the page.'))
      .finally(() => {
        clearTimeout(slow)
        setWaking(false)
      })
  }, [])

  const result = history.find((h) => h.id === viewing) ?? null
  const pauseRef = useReveal<HTMLDivElement>(pause)
  const resultRef = useReveal<HTMLDivElement>(viewing)

  const onEvent = (e: AgentEvent) => {
    if (e.type === 'thread') setThreadId(e.thread_id)
    else if (e.type === 'node') setSteps((s) => [...s, { node: e.node, detail: e.detail }])
    else if (e.type === 'interrupt') {
      setPause(e.payload)
      if (e.payload.type === 'clarify') setRounds((r) => r + 1)
    } else if (e.type === 'done') {
      const saved: SavedBrief = { id: crypto.randomUUID(), savedAt: Date.now(), brief: e.brief, markdown: e.markdown, postings: e.postings }
      setHistory((h) => {
        const next = [saved, ...h]
        saveHistory(next)
        return next
      })
      setViewing(saved.id)
      setLastRun(saved.id)
    } else if (e.type === 'error') setError(e.message)
  }

  const run = async (fn: (signal: AbortSignal) => Promise<void>) => {
    const ctrl = new AbortController()
    abort.current = ctrl
    setBusy(true)
    setError(null)
    setPause(null)
    try {
      await fn(ctrl.signal)
    } catch (err) {
      if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (abort.current === ctrl) {
        abort.current = null
        setBusy(false)
      }
    }
  }

  const start = (request: string, autoApprove: boolean) => {
    setSteps([])
    setAnswered([])
    setRounds(0)
    setViewing(null)
    setThreadId(null)
    setNotice(null)
    setStartedAt(Date.now())
    run((signal) => startRun(request, autoApprove, onEvent, signal))
  }

  const resume = (value: unknown) => {
    if (!threadId) return
    if (pause?.type === 'clarify' && value && typeof value === 'object') {
      setAnswered((a) => [...a, ...Object.entries(value as Record<string, string>).map(([question, answer]) => ({ question, answer }))])
    }
    run((signal) => resumeRun(threadId, value, onEvent, signal))
  }

  const cancel = () => {
    abort.current?.abort()
    abort.current = null
    setBusy(false)
    setPause(null)
    setThreadId(null)
    setStartedAt(null)
    setSteps([])
    setNotice('Run cancelled. Nothing was saved.')
  }

  const running = busy && !pause
  const current = steps.length ? stepLabel(steps[steps.length - 1].node) : null
  // Progress belongs to the current run: hide it while an older saved brief is open.
  const showTrace = busy || !!pause || (steps.length > 0 && (viewing === null || viewing === lastRun))
  const showAside = showTrace || history.length > 0

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="flex h-14 items-center px-4 sm:px-6">
          <a href="/" className="flex items-center gap-2.5 text-ink">
            <Logo />
            <span className="text-base font-bold tracking-[-0.01em]">Talent Market Scout</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        <div className={cx('grid gap-6 lg:gap-8', showAside && 'lg:grid-cols-[minmax(0,1fr)_280px]')}>
          <div className="min-w-0 space-y-6">
            <RequestForm running={running} paused={!!pause} onSubmit={start} onCancel={cancel} />
            {error && (
              <Notice title="Something went wrong" onDismiss={() => setError(null)}>
                {error}
              </Notice>
            )}
            {waking && (
              <Notice tone="info" title="Waking the server">
                It sleeps when idle on the free tier and takes about 30 seconds to start. You can type your request meanwhile.
              </Notice>
            )}
            {notice && <Notice tone="info" title={notice} onDismiss={() => setNotice(null)} />}
            {pause && (
              <div ref={pauseRef} tabIndex={-1} className="scroll-mt-6 outline-none">
                {pause.type === 'clarify' && (
                  <ClarifyCard
                    key={steps.length}
                    reason={pause.reason}
                    questions={pause.questions}
                    earlier={answered}
                    round={rounds}
                    busy={busy}
                    onAnswer={resume}
                  />
                )}
                {pause.type === 'approve_plan' && <PlanCard key={steps.length} plan={pause.plan} busy={busy} onApprove={resume} />}
              </div>
            )}
            {running && (
              <section aria-live="polite" className="rounded-md border border-line bg-surface p-5 sm:p-7">
                <p className="text-base font-semibold text-ink">Building your brief</p>
                <p className="mt-1 mb-5 text-sm text-muted">
                  {current ? `Done: ${current.toLowerCase()}.` : 'Reading the request.'} A full brief usually takes one to two
                  minutes.
                </p>
                <Skeleton />
              </section>
            )}
            {result && (
              <div ref={resultRef} tabIndex={-1} className="scroll-mt-6 outline-none">
                <BriefView key={result.id} brief={result.brief} markdown={result.markdown} postings={result.postings} />
              </div>
            )}
          </div>
          {showAside && (
            <aside className="min-w-0 space-y-6 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
              {showTrace && <Trace steps={steps} running={running} startedAt={startedAt} />}
              {history.length > 0 && (
                <SavedBriefs
                  items={history}
                  current={viewing}
                  disabled={busy || !!pause}
                  onOpen={setViewing}
                  onClear={() => {
                    setHistory([])
                    saveHistory([])
                    setViewing(null)
                  }}
                />
              )}
            </aside>
          )}
        </div>
      </main>
    </div>
  )
}

interface SavedProps {
  items: SavedBrief[]
  current: string | null
  disabled: boolean
  onOpen: (id: string) => void
  onClear: () => void
}

function SavedBriefs({ items, current, disabled, onOpen, onClear }: SavedProps) {
  const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return (
    <section aria-labelledby="saved" className="rounded-md border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="saved" className="text-sm font-semibold text-ink">
          Recent briefs
        </h2>
        <button type="button" onClick={onClear} className="min-h-8 text-xs text-muted hover:text-ink hover:underline">
          Clear
        </button>
      </div>
      <ul className="-mx-2 mt-1">
        {items.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onOpen(h.id)}
              aria-current={h.id === current || undefined}
              className={cx(
                'w-full rounded-sm px-2 py-2 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60',
                h.id === current ? 'bg-accent-weak' : 'hover:bg-subtle',
              )}
            >
              <span className={cx('block text-sm font-medium', h.id === current ? 'text-accent' : 'text-ink')}>{h.brief.role}</span>
              <span className="block text-xs text-muted">
                {h.brief.location}, {when.format(h.savedAt)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Saved in this browser only.</p>
    </section>
  )
}

/** Brand mark: rising bars, for reading the job market. */
function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <rect width="26" height="26" rx="6" fill="var(--color-ink)" />
      <rect x="6" y="14" width="3.2" height="6" rx="1" fill="#fff" opacity="0.5" />
      <rect x="11.4" y="10" width="3.2" height="10" rx="1" fill="#fff" opacity="0.75" />
      <rect x="16.8" y="6" width="3.2" height="14" rx="1" fill="#8fb0ff" />
    </svg>
  )
}
