import type { ReactNode } from 'react'
import { Badge, type BadgeTone } from '../ui/Badge'

interface PageHeaderProps {
  title: string
  description: string
  badgeLabel?: string
  badgeTone?: BadgeTone
  actions?: ReactNode
}

export function PageHeader({
  title,
  description,
  badgeLabel,
  badgeTone = 'forest',
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          {badgeLabel ? (
            <Badge tone={badgeTone} dot>
              {badgeLabel}
            </Badge>
          ) : null}
        </div>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">{description}</p>
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </div>
  )
}
