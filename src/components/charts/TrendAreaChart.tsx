import { useId, useState } from 'react'
import type { WeeklyFlowPoint } from '../../types/domain'
import { formatNumber } from '../../utils/formatters'

interface TrendAreaChartProps {
  data: WeeklyFlowPoint[]
  ariaLabel?: string
}

export function TrendAreaChart({
  data,
  ariaLabel = 'Donations versus deliveries trend chart',
}: TrendAreaChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)
  const uid = useId()
  const forestFillId = `wg-forest-fill-${uid}`
  const tealFillId = `wg-teal-fill-${uid}`

  if (data.length === 0) {
    return null
  }

  const width = 620
  const height = 240
  const padLeft = 44
  const padRight = 20
  const padTop = 20
  const padBottom = 34
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const maxVal = Math.max(
    10,
    ...data.flatMap((d) => [d.donated, d.delivered]),
  )
  const yCeiling = Math.ceil(maxVal / 50) * 50

  const getX = (index: number) =>
    data.length === 1
      ? padLeft + plotW / 2
      : padLeft + (index / (data.length - 1)) * plotW

  const getY = (value: number) =>
    padTop + plotH - (value / yCeiling) * plotH

  const donatedPoints = data.map((d, i) => `${getX(i)},${getY(d.donated)}`).join(' ')
  const deliveredPoints = data.map((d, i) => `${getX(i)},${getY(d.delivered)}`).join(' ')

  const donatedArea = `${padLeft},${padTop + plotH} ${donatedPoints} ${getX(data.length - 1)},${padTop + plotH}`
  const deliveredArea = `${padLeft},${padTop + plotH} ${deliveredPoints} ${getX(data.length - 1)},${padTop + plotH}`

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(yCeiling * ratio))
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-forest-700" aria-hidden="true" />
            Donated Units
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-500" aria-hidden="true" />
            Delivered Units
          </span>
        </div>
        <div className="min-h-5 text-xs tabular-nums text-ink-muted">
          {activePoint ? (
            <span>
              <strong className="text-ink">{activePoint.label}:</strong>{' '}
              {formatNumber(activePoint.donated)} donated ·{' '}
              {formatNumber(activePoint.delivered)} delivered
            </span>
          ) : (
            <span className="text-ink-subtle">Hover a point to inspect figures</span>
          )}
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={ariaLabel}
          className="h-56 w-full min-w-[360px]"
        >
          <defs>
            <linearGradient id={forestFillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B4332" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#1B4332" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={tealFillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3A7D89" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#3A7D89" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => {
            const y = getY(tick)
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E6E1D6"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#74837B] text-[10px]"
                >
                  {tick}
                </text>
              </g>
            )
          })}

          <polygon points={donatedArea} fill={`url(#${forestFillId})`} />
          <polygon points={deliveredArea} fill={`url(#${tealFillId})`} />

          <polyline
            fill="none"
            stroke="#1B4332"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={donatedPoints}
          />
          <polyline
            fill="none"
            stroke="#3A7D89"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={deliveredPoints}
          />

          {data.map((d, i) => {
            const cx = getX(i)
            const yDonated = getY(d.donated)
            const yDelivered = getY(d.delivered)
            const isActive = hoveredIdx === i

            return (
              <g
                key={d.label}
                tabIndex={0}
                aria-label={`${d.label}: ${formatNumber(d.donated)} donated, ${formatNumber(d.delivered)} delivered`}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(i)}
                onBlur={() => setHoveredIdx(null)}
                className="cursor-pointer focus:outline-none"
              >
                {isActive ? (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={padTop + plotH}
                    stroke="#D97706"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                ) : null}

                <circle
                  cx={cx}
                  cy={yDonated}
                  r={isActive ? 5.5 : 3.5}
                  fill="#1B4332"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <circle
                  cx={cx}
                  cy={yDelivered}
                  r={isActive ? 5.5 : 3.5}
                  fill="#3A7D89"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[11px] ${
                    isActive ? 'fill-[#17241E] font-semibold' : 'fill-[#74837B]'
                  }`}
                >
                  {d.label}
                </text>
                <rect
                  x={cx - 24}
                  y={padTop}
                  width={48}
                  height={plotH + 24}
                  fill="transparent"
                />
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
