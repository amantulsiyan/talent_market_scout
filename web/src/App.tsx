import { BriefView } from './components/BriefView'
import { ClarifyCard } from './components/ClarifyCard'
import { Header } from './components/Header'
import { PlanCard } from './components/PlanCard'
import { RequestForm } from './components/RequestForm'
import { SavedBriefs } from './components/SavedBriefs'
import { Trace } from './components/Trace'
import { useReveal } from './hooks/useReveal'
import { useRun } from './hooks/useRun'
import { useServer } from './hooks/useServer'
import { stepLabel } from './lib/steps'
import { Notice, Skeleton, cx } from './ui'

export default function App() {
  const r = useRun()
  const waking = useServer(r.setError)
  const pauseRef = useReveal<HTMLDivElement>(r.pause)
  const resultRef = useReveal<HTMLDivElement>(r.viewing)

  const current = r.steps.length ? stepLabel(r.steps[r.steps.length - 1].node) : null
  const showAside = r.showTrace || r.history.length > 0

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        <div className={cx('grid gap-6 lg:gap-8', showAside && 'lg:grid-cols-[minmax(0,1fr)_280px]')}>
          <div className="min-w-0 space-y-6">
            <RequestForm running={r.running} paused={!!r.pause} onSubmit={r.start} onCancel={r.cancel} />
            {r.error && (
              <Notice title="Something went wrong" onDismiss={() => r.setError(null)}>
                {r.error}
              </Notice>
            )}
            {waking && (
              <Notice tone="info" title="Waking the server">
                It sleeps when idle on the free tier and takes about 30 seconds to start. You can type your request meanwhile.
              </Notice>
            )}
            {r.notice && <Notice tone="info" title={r.notice} onDismiss={() => r.setNotice(null)} />}
            {r.pause && (
              <div ref={pauseRef} tabIndex={-1} className="scroll-mt-6 outline-none">
                {r.pause.type === 'clarify' && (
                  <ClarifyCard
                    key={r.steps.length}
                    reason={r.pause.reason}
                    questions={r.pause.questions}
                    earlier={r.answered}
                    round={r.rounds}
                    busy={r.busy}
                    onAnswer={r.resume}
                  />
                )}
                {r.pause.type === 'approve_plan' && (
                  <PlanCard key={r.steps.length} plan={r.pause.plan} busy={r.busy} onApprove={r.resume} />
                )}
              </div>
            )}
            {r.running && (
              <section aria-live="polite" className="rounded-md border border-line bg-surface p-5 sm:p-7">
                <p className="text-base font-semibold text-ink">Building your brief</p>
                <p className="mt-1 mb-5 text-sm text-muted">
                  {current ? `Done: ${current.toLowerCase()}.` : 'Reading the request.'} A full brief usually takes one to two
                  minutes.
                </p>
                <Skeleton />
              </section>
            )}
            {r.result && (
              <div ref={resultRef} tabIndex={-1} className="scroll-mt-6 outline-none">
                <BriefView key={r.result.id} brief={r.result.brief} markdown={r.result.markdown} postings={r.result.postings} />
              </div>
            )}
          </div>
          {showAside && (
            <aside className="min-w-0 space-y-6 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
              {r.showTrace && <Trace steps={r.steps} running={r.running} startedAt={r.startedAt} />}
              {r.history.length > 0 && (
                <SavedBriefs
                  items={r.history}
                  current={r.viewing}
                  disabled={r.busy || !!r.pause}
                  onOpen={r.setViewing}
                  onClear={r.clearHistory}
                />
              )}
            </aside>
          )}
        </div>
      </main>
    </div>
  )
}
