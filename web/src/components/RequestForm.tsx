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
        className="mt-2 flex items-stretch border-b-2 border-ink focus-within:border-accent"
      >
        <input
          id="request"
          className="min-w-0 flex-1 bg-transparent py-3 font-serif text-2xl placeholder:text-faint focus:outline-none disabled:text-muted sm:text-3xl"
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
          className="my-2 shrink-0 bg-ink px-4 text-sm font-medium text-paper transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:bg-line disabled:text-faint"
        >
          {paused ? 'Waiting on you' : running ? 'Running…' : 'Run'}
        </button>
      </form>

      <p className="mt-3 text-sm text-muted">
        Examples:{' '}
        {EXAMPLES.map((ex, i) => (
          <span key={ex}>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setText(ex)
                submit(ex)
              }}
              className="text-ink underline decoration-line underline-offset-4 hover:decoration-accent disabled:text-faint disabled:no-underline"
            >
              {ex}
            </button>
            {i < EXAMPLES.length - 1 && <span className="text-faint"> · </span>}
          </span>
        ))}
      </p>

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
            className="h-3.5 w-3.5 accent-accent"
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
