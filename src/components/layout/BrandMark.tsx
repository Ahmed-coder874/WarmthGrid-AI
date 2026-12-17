import { Flame } from 'lucide-react'

interface BrandMarkProps {
  compact?: boolean
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-amber-300 shadow-xs">
        <Flame className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-display text-base font-bold tracking-tight text-ink">
            WarmthGrid
          </span>
          <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-700">
            AI
          </span>
        </div>
        {!compact ? (
          <p className="text-[11px] text-ink-subtle">
            Turning donated warmth into delivered warmth
          </p>
        ) : null}
      </div>
    </div>
  )
}
