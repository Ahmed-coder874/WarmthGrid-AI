interface LoadingSkeletonProps {
  rows?: number
  variant?: 'cards' | 'table'
}

export function LoadingSkeleton({
  rows = 3,
  variant = 'cards',
}: LoadingSkeletonProps) {
  if (variant === 'table') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading demonstration records"
        className="space-y-3 rounded-2xl border border-border-warm bg-surface p-5"
      >
        <div className="h-5 w-48 animate-pulse rounded-md bg-surface-muted" />
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 border-t border-border-warm/60 pt-3"
          >
            <div className="h-4 w-1/3 animate-pulse rounded bg-surface-muted" />
            <div className="h-4 w-1/5 animate-pulse rounded bg-surface-muted" />
            <div className="h-4 w-16 animate-pulse rounded-full bg-surface-muted" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      aria-busy="true"
      aria-label="Loading demonstration cards"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-border-warm bg-surface p-5 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center justify-between">
            <div className="h-4 w-24 animate-pulse rounded bg-surface-muted" />
            <div className="h-6 w-16 animate-pulse rounded-full bg-surface-muted" />
          </div>
          <div className="mt-4 h-6 w-3/4 animate-pulse rounded bg-surface-muted" />
          <div className="mt-2 h-4 w-1/2 animate-pulse rounded bg-surface-muted" />
          <div className="mt-5 h-2.5 w-full animate-pulse rounded-full bg-surface-muted" />
        </div>
      ))}
    </div>
  )
}
