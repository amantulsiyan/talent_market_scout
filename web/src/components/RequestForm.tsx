import { useRef, useState } from 'react'
import { Button, Checkbox, Panel, TextButton, TextField } from '../ui'

const EXAMPLES = ['Data Analyst, Bangalore', 'Engineer, Texas', 'Registered Nurse, London', 'Welder, Pune']

interface Props {
  /** A run is streaming. */
  running: boolean
  /** A run is waiting on the user (questions or search review). */
  paused: boolean
  onSubmit: (request: string, autoApprove: boolean) => void
  onCancel: () => void
}

export function RequestForm({ running, paused, onSubmit, onCancel }: Props) {
  const active = running || paused
  const [text, setText] = useState('')
  const [auto, setAuto] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  return (
    <Panel
      title="Build a hiring-market brief"
      description="Enter a role and a city. The agent reads recent job postings and reports demand, pay and skills, citing the postings behind every claim."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim() && !active) onSubmit(text.trim(), auto)
        }}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <TextField
          ref={input}
          className="flex-1"
          size="lg"
          label="Role and location"
          placeholder="Data Analyst, Bangalore"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          disabled={active}
          autoComplete="off"
        />
        <div className="flex gap-2">
          <Button
            type="submit"
            size="lg"
            className="flex-1 sm:w-40 sm:flex-none"
            disabled={!text.trim()}
            loading={active}
            loadingLabel={paused ? 'Waiting for you' : 'Building…'}
          >
            Build brief
          </Button>
          {active && (
            <Button size="lg" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      <div className="mt-4 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span>Try</span>
          {EXAMPLES.map((ex) => (
            <TextButton
              key={ex}
              disabled={active}
              onClick={() => {
                setText(ex)
                input.current?.focus()
              }}
              className="min-h-8 disabled:cursor-not-allowed disabled:text-faint disabled:no-underline"
            >
              {ex}
            </TextButton>
          ))}
        </div>
        <Checkbox
          className="self-start"
          label="Skip search review"
          checked={auto}
          onChange={(e) => setAuto(e.target.checked)}
          disabled={active}
        />
      </div>
    </Panel>
  )
}
