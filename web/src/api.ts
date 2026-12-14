import type { AgentEvent } from './types'

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

/** POST and read the NDJSON event stream line by line. */
async function stream(path: string, body: unknown, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) {
  const res = await fetch(`${BASE}${path}`, {
    signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok || !res.body) {
    let msg = `Request failed (${res.status})`
    try {
      msg = (await res.json()).detail ?? msg
    } catch {
      /* not JSON */
    }
    throw new Error(msg)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim()
      buf = buf.slice(nl + 1)
      if (line) onEvent(JSON.parse(line) as AgentEvent)
    }
  }
  if (buf.trim()) onEvent(JSON.parse(buf) as AgentEvent)
}

export const startRun = (request: string, autoApprove: boolean, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) =>
  stream('/api/runs', { request, auto_approve: autoApprove }, onEvent, signal)

export const resumeRun = (threadId: string, value: unknown, onEvent: (e: AgentEvent) => void, signal?: AbortSignal) =>
  stream(`/api/runs/${threadId}/resume`, { value }, onEvent, signal)

export async function health(): Promise<{ ok: boolean; missing: string[]; persistence: string }> {
  const r = await fetch(`${BASE}/api/health`)
  return r.json()
}
