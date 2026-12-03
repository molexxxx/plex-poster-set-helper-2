import { toggleChoice } from '../../utils/posterGroups'
import styles from './ToggleGroup.module.css'

interface Props<T extends string>
{
  /** The choices, in display order. */
  options: ReadonlyArray<{ value: T; label: string }>
  value: Iterable<T>
  onChange: (next: Set<T>) => void
  /** Accessible name when no visible label is linked through `ariaLabelledBy`. */
  label: string
  ariaLabelledBy?: string
  ariaDescribedBy?: string
  disabled?: boolean
  className?: string
}

/** A row of toggle buttons for picking several choices, with at least one kept on. */
export default function ToggleGroup<T extends string>({ options, value, onChange, label, ariaLabelledBy, ariaDescribedBy, disabled, className }: Props<T>)
{
  const on = new Set(value)

  function toggle(choice: T)
  {
    const next = toggleChoice(on, choice)
    if (next) onChange(next)
  }

  return (
    <div
      role="group"
      aria-label={ariaLabelledBy ? undefined : label}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      className={`${styles.group} ${className ?? ''}`}
    >
      {options.map(option =>
      {
        const pressed = on.has(option.value)
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            className={`${styles.toggle} ${pressed ? styles.on : ''}`}
            onClick={() => toggle(option.value)}
            disabled={disabled}
            title={pressed && on.size === 1 ? 'At least one stays on' : undefined}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
