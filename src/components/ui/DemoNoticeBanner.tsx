import { Info, RotateCcw } from 'lucide-react'
import { Button } from './Button'

interface DemoNoticeBannerProps {
  compact?: boolean
  onReset?: () => void
}

export function DemoNoticeBanner({
  compact = false,
  onReset,
}: DemoNoticeBannerProps) {
  if (compact) {
    return (
      <div
        role="note"
        aria-label="Milestone 1 demonstration data notice"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900"
      >
        <span className="inline-flex items-center gap-2">
          <Info className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            <strong>Hybrid preview:</strong> Sample records and workflows are local
            demonstration data. Sign-in, collection centre records, and donation
            registration, shelter operations, allocation recommendations,
            volunteer and delivery operations, and role-scoped summaries have separate
            AWS-backed panels. Sample previews and trend charts remain local demos.
          </span>
        </span>
        {onReset ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="h-7 text-amber-800 hover:bg-amber-100"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset demo data
          </Button>
        ) : null}
      </div>
    )
  }

  return (
    <div
      role="note"
      aria-label="Milestone 1 demonstration scope"
      className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-950 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <Info className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="font-semibold text-amber-900">
            Milestone 1 Frontend Foundation — Sample Demonstration Data
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
            Sample inventory previews, heuristic allocation previews, sample
            dispatch/delivery workflows, and trend charts use local demonstration
            data. Separate panels read authorized AWS records and call the existing
            shelter, allocation, donation, and delivery operations. Live AI is not
            connected.
          </p>
        </div>
      </div>
      {onReset ? (
        <Button
          variant="outline"
          size="sm"
          onClick={onReset}
          className="shrink-0 border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Demo State
        </Button>
      ) : null}
    </div>
  )
}
