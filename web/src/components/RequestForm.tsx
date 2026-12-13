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
    <section>
      <label htmlFor="request" className="label">
        Role and location
      </label>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className="mt-2 flex flex-col gap-3 rounded-md border border-line bg-surface p-2 pl-4 shadow-[0_1px_0_var(--color-line)] focus-within:border-accent sm:flex-row sm:items-stretch"
      >
        <input
          id="request"
          className="condensed min-w-0 flex-1 bg-transparent py-2 text-3xl font-semibold placeholder:font-normal placeholder:text-faint focus:outline-none focus-visible:outline-none disabled:text-muted sm:text-4xl"
          placeholder="Data Analyst, Bangalore"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          aria-label="Hiring request"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="shrink-0 rounded bg-accent px-6 py-3 font-display text-base font-semibold text-white transition-colors hover:bg-ink disabled:bg-line disabled:text-muted"
        >
          {paused ? 'Waiting on you' : running ? 'Building brief…' : 'Build brief'}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>Try</span>
        {EXAMPLES.map((ex) => (
          <button key={ex}
              type="button"
              disabled={busy}
              onClick={() => {
                setText(ex)
                submit(ex)
              }}
              className="rounded-full border border-line bg-surface px-3 py-1 text-ink hover:border-accent hover:text-accent disabled:text-faint"
            >
              {ex}
            </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-muted">
        <label className="flex items-center gap-2">
          Name
          <input
            className="w-32 border-b border-line bg-transparent px-1 py-0.5 text-ink focus:border-accent focus:outline-none"
            placeholder="guest"
            value={user}
            onChange={(e) => setUser(e.target.value)}
            disabled={busy}
          />
          <span className="text-xs text-faint">used to remember your preferences</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-accent"
            checked={auto}
            onChange={(e) => setAuto(e.target.checked)}
            disabled={busy}
          />
          Skip plan review
        </label>
      </div>
    </section>
  )
}
