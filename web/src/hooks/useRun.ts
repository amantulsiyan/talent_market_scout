import { useRef, useState } from 'react'
import { resumeRun, startRun } from '../api'
import { loadHistory, saveHistory, type SavedBrief } from '../lib/history'
import type { AgentEvent, Pause, TraceStep } from '../types'

/** One agent run at a time: streams events, holds the pause, saves finished briefs. */
export function useRun() {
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
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const abort = useRef<AbortController | null>(null)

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

  const clearHistory = () => {
    setHistory([])
    saveHistory([])
    setViewing(null)
  }

  return {
    steps, pause, answered, rounds, history, viewing, setViewing, error, setError, notice, setNotice,
    busy, startedAt, start, resume, cancel, clearHistory,
    running: busy && !pause,
    result: history.find((h) => h.id === viewing) ?? null,
    // Progress belongs to the current run: hide it while an older saved brief is open.
    showTrace: busy || !!pause || (steps.length > 0 && (viewing === null || viewing === lastRun)),
  }
}
