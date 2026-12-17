interface ProgressBarProps {
  value: number
  max: number
  tone?: 'forest' | 'teal' | 'amber' | 'danger'
  label?: string
  showPercent?: boolean
}

const BAR_COLORS = {
  forest: 'bg-forest-600',
  teal: 'bg-teal-600',
  amber: 'bg-amber-500',
  danger: 'bg-rose-600',
}

export function ProgressBar({
  value,
  max,
  tone = 'forest',
  label,
  showPercent = false,
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 1 : max
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)))

  return (
    <div className="w-full">
      {label || showPercent ? (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          {label ? <span className="font-medium text-ink-muted">{label}</span> : <span />}
          {showPercent ? (
            <span className="font-medium tabular-nums text-ink">{pct}%</span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${BAR_COLORS[tone]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}
