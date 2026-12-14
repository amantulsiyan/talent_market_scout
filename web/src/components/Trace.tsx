import { useEffect, useState } from 'react'
import { displaySteps, stepLabel } from '../lib/steps'
import type { TraceStep } from '../types'
import { cx, Icon } from '../ui'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function useElapsed(startedAt: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [running])
  return startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0
}

/** Run progress: completed steps with a check, the running step last, elapsed time on top. */
export function Trace({ steps, running, startedAt }: { steps: TraceStep[]; running: boolean; startedAt: number | null }) {
  const elapsed = useElapsed(startedAt, running)
  const shown = displaySteps(steps)
  return (
    <section aria-labelledby="runlog" className="rounded-md border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="runlog" className="text-sm font-semibold text-ink">
          Progress
        </h2>
        {startedAt && <span className="text-xs text-muted tabular">{clock(elapsed)}</span>}
      </div>
      <ol className="mt-3 space-y-2.5" aria-label="Agent progress">
        {shown.map((s, i) => (
          <li key={i} className="enter flex gap-2.5 text-sm">
            <Icon
              name={s.node === 'broaden' ? 'alert' : 'check'}
              size={16}
              className={cx('mt-0.5 shrink-0', s.node === 'broaden' ? 'text-warn' : 'text-good')}
            />
            <div className="min-w-0">
              <p className="text-ink">{stepLabel(s.node)}</p>
              {s.detail && <p className="text-xs break-words text-muted">{s.detail}</p>}
            </div>
          </li>
        ))}
        {running && (
          <li className="flex gap-2.5 text-sm text-muted" aria-current="step">
            <span className="mt-1 ml-0.5 h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none" aria-hidden />
            Working…
          </li>
        )}
      </ol>
    </section>
  )
}
