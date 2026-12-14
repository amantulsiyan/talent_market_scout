import { useId } from 'react'
import { cx } from './cx'

interface Props {
  legend: string
  options: string[]
  value: string | null
  onChange: (value: string) => void
  disabled?: boolean
}

/**
 * Single-choice question as native radio buttons styled as options.
 * Arrow keys move between options, as with any radio group.
 */
export function ChoiceGroup({ legend, options, value, onChange, disabled }: Props) {
  const name = useId()
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-3 text-base font-semibold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const checked = value === opt
          return (
            <label
              key={opt}
              className={cx(
                'inline-flex min-h-10 cursor-pointer items-center rounded-sm border px-3.5 text-sm transition-colors duration-150',
                'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                checked ? 'border-accent bg-accent-weak font-semibold text-accent' : 'border-line-strong bg-surface text-ink hover:border-ink',
              )}
            >
              <input
                type="radio"
                name={name}
                value={opt}
                checked={checked}
                onChange={() => onChange(opt)}
                className="sr-only"
              />
              {opt}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
