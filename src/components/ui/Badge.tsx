import type { ReactNode } from 'react'

export type BadgeTone =
  | 'forest'
  | 'teal'
  | 'amber'
  | 'danger'
  | 'neutral'

const TONE_CLASSES: Record<BadgeTone, string> = {
  forest: 'bg-forest-50 text-forest-700 border-forest-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-rose-50 text-rose-800 border-rose-200',
  neutral: 'bg-surface-muted text-ink-muted border-border-warm',
}

interface BadgeProps {
  tone?: BadgeTone
  children: ReactNode
  dot?: boolean
  className?: string
}

const DOT_CLASSES: Record<BadgeTone, string> = {
  forest: 'bg-forest-600',
  teal: 'bg-teal-600',
  amber: 'bg-amber-500',
  danger: 'bg-rose-600',
  neutral: 'bg-ink-subtle',
}

export function Badge({
  tone = 'neutral',
  children,
  dot = false,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-tight ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot ? (
        <span
          className={`h-1.5 w-1.5 rounded-full ${DOT_CLASSES[tone]}`}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  )
}
