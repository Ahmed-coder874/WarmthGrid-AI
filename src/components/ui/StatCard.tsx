import type { ReactNode } from 'react'

type AccentTone = 'forest' | 'teal' | 'amber'

const ICON_BG: Record<AccentTone, string> = {
  forest: 'bg-forest-50 text-forest-700',
  teal: 'bg-teal-50 text-teal-600',
  amber: 'bg-amber-50 text-amber-600',
}

interface StatCardProps {
  label: string
  value: string | number
  hint?: string
  icon: ReactNode
  tone?: AccentTone
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'forest',
}: StatCardProps) {
  return (
    <div className="rounded-2xl border border-border-warm bg-surface p-5 shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-subtle">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-ink sm:text-3xl">
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ICON_BG[tone]}`}
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
      {hint ? (
        <p className="mt-3 text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  )
}
