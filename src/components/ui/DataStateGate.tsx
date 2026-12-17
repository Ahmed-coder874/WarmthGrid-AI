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
  emptyTitle = 'No demonstration records displayed',
  emptyDescription = 'The UI state preview is currently set to Empty State. Switch back to Normal Demo View to inspect sample records.',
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
        actionLabel="Return to Demo Data"
        onAction={onRestoreNormal}
      />
    )
  }
  return <>{children}</>
}
