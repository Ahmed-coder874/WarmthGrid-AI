import { useState } from 'react'
import { formatNumber } from '../../utils/formatters'

export interface DonutSlice {
  label: string
  value: number
  color: string
}

interface DonutChartProps {
  slices: DonutSlice[]
  centerLabel: string
  ariaLabel?: string
}

export function DonutChart({
  slices,
  centerLabel,
  ariaLabel = 'Distribution breakdown chart',
}: DonutChartProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null)
  const total = slices.reduce((sum, s) => sum + s.value, 0)

  const radius = 56
  const strokeWidth = 18
  const circumference = 2 * Math.PI * radius
  const safeTotal = total <= 0 ? 1 : total

  const segmentOffsets = slices.reduce<number[]>((acc, _slice, idx) => {
    if (idx === 0) return [0]
    const prev = slices[idx - 1]
    const prevLen = (prev.value / safeTotal) * circumference
    return [...acc, acc[idx - 1] + prevLen]
  }, [])

  const activeSlice = activeIdx !== null ? slices[activeIdx] : null

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
        <svg
          viewBox="0 0 160 160"
          role="img"
          aria-label={ariaLabel}
          className="h-full w-full -rotate-90"
        >
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="#F3EFE6"
            strokeWidth={strokeWidth}
          />
          {slices.map((slice, idx) => {
            const dashLength = (slice.value / safeTotal) * circumference
            const dashOffset = -segmentOffsets[idx]
            const isActive = activeIdx === idx

            return (
              <circle
                key={slice.label}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isActive ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
                className="cursor-pointer transition-all duration-200"
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
              />
            )
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-bold tabular-nums text-ink">
            {formatNumber(activeSlice ? activeSlice.value : total)}
          </span>
          <span className="max-w-[92px] truncate text-[11px] font-medium text-ink-subtle">
            {activeSlice ? activeSlice.label : centerLabel}
          </span>
        </div>
      </div>

      <ul className="w-full space-y-2 text-xs">
        {slices.map((slice, idx) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0
          return (
            <li
              key={slice.label}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 transition ${
                activeIdx === idx ? 'bg-surface-muted' : 'hover:bg-surface-muted/60'
              }`}
            >
              <span className="flex items-center gap-2 font-medium text-ink">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                {slice.label}
              </span>
              <span className="tabular-nums text-ink-muted">
                <strong className="text-ink">{formatNumber(slice.value)}</strong> (
                {pct}%)
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
