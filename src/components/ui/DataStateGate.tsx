import type { ReactNode } from 'react'
import type { DataViewMode } from '../../types/domain'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { LoadingSkeleton } from './LoadingSkeleton'

interface DataStateGateProps {
  mode: DataViewMode
  onRestoreNormal: () => void
  skeletonVariant?: 'cards' | 'table'
  emptyTitle?: string
  emptyDescription?: string
  children: ReactNode
}

export function DataStateGate({
  mode,
  onRestoreNormal,
  skeletonVariant = 'cards',
  emptyTitle = 'No records available',
  emptyDescription = 'No operational records are currently available for your account.',
  children,
}: DataStateGateProps) {
  if (mode === 'loading') {
    return <LoadingSkeleton variant={skeletonVariant} rows={3} />
  }
  if (mode === 'error') {
    return <ErrorState onRetry={onRestoreNormal} />
  }
  if (mode === 'empty') {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        actionLabel="Retry"
        onAction={onRestoreNormal}
      />
    )
  }
  return <>{children}</>
}
