import { formatNumber } from '../../utils/formatters'

export interface BarDatum {
  label: string
  value: number
  secondaryLabel?: string
  tone?: 'forest' | 'teal' | 'amber'
}

interface CategoryBarChartProps {
  items: BarDatum[]
  unitSuffix?: string
}

const TONE_CLASS = {
  forest: 'bg-forest-600',
  teal: 'bg-teal-500',
  amber: 'bg-amber-500',
}

export function CategoryBarChart({
  items,
  unitSuffix = 'units',
}: CategoryBarChartProps) {
  const maxVal = Math.max(1, ...items.map((item) => item.value))

  return (
    <div className="space-y-3.5">
      {items.map((item) => {
        const widthPct = item.value > 0 ? Math.max(4, Math.round((item.value / maxVal) * 100)) : 0
        const tone = item.tone ?? 'forest'

        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-medium text-ink">{item.label}</span>
              <span className="tabular-nums text-ink-muted">
                <strong className="text-ink">{formatNumber(item.value)}</strong>{' '}
                {unitSuffix}
                {item.secondaryLabel ? ` · ${item.secondaryLabel}` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className={`h-full rounded-full transition-all duration-300 ${TONE_CLASS[tone]}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
