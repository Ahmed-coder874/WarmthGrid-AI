import type { DataViewMode } from '../../types/domain'

interface StatePreviewToolbarProps {
  mode: DataViewMode
  onChange: (mode: DataViewMode) => void
}

const MODES: { value: DataViewMode; label: string }[] = [
  { value: 'normal', label: 'Demo Data' },
  { value: 'loading', label: 'Loading' },
  { value: 'empty', label: 'Empty' },
  { value: 'error', label: 'Error' },
]

export function StatePreviewToolbar({
  mode,
  onChange,
}: StatePreviewToolbarProps) {
  return (
    <div
      role="group"
      aria-label="UI state preview selector"
      className="inline-flex items-center gap-1 rounded-xl border border-border-warm bg-surface-muted/70 p-1"
    >
      <span className="hidden px-2 text-[11px] font-medium text-ink-subtle sm:inline">
        UI State:
      </span>
      {MODES.map((item) => {
        const active = mode === item.value
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            aria-pressed={active}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              active
                ? 'bg-surface text-forest-800 shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
