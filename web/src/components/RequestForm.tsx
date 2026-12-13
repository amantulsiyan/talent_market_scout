import { useState } from 'react'

const EXAMPLES = ['Data Analyst, Bangalore', 'Engineer, Texas', 'Registered Nurse, London', 'Welder, Pune']

interface Props {
  busy: boolean
  paused?: boolean
  onSubmit: (request: string, userId: string, autoApprove: boolean) => void
}

export function RequestForm({ busy: running, paused = false, onSubmit }: Props) {
  const busy = running || paused
  const [text, setText] = useState('')
  const [user, setUser] = useState(() => localStorage.getItem('scout-user') ?? '')
  const [auto, setAuto] = useState(false)

  const submit = (value = text) => {
    if (!value.trim() || busy) return
    localStorage.setItem('scout-user', user)
    onSubmit(value.trim(), user || 'guest', auto)
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input
          className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-base outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          placeholder="Role and location, e.g. Data Analyst, Bangalore"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          aria-label="Hiring request"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {paused ? 'Waiting for you ↓' : running ? 'Scouting…' : 'Scout the market'}
        </button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-500">Try:</span>
        {EXAMPLES.map((ex) => (
          <button
            key={ex}
            type="button"
            disabled={busy}
            onClick={() => {
              setText(ex)
              submit(ex)
            }}
            className="rounded-full border border-slate-200 px-3 py-1 text-slate-600 transition hover:border-brand-500 hover:text-brand-700 disabled:opacity-50"
          >
            {ex}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
        <label className="flex items-center gap-2">
          Your name
          <input
            className="w-36 rounded-lg border border-slate-300 px-2 py-1 outline-none focus:border-brand-500"
            placeholder="guest"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            disabled={busy}
          />
          <span className="text-xs text-slate-400">remembers your preferences</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} disabled={busy} />
          Skip plan review
        </label>
      </div>
    </div>
  )
}
