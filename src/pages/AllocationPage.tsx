import {
  ArrowRight,
  CheckCircle2,
  Info,
  MapPin,
  Package,
  Scale,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { DataStateGate } from '../components/ui/DataStateGate'
import { EmptyState } from '../components/ui/EmptyState'
import { ProgressBar } from '../components/ui/ProgressBar'
import { ITEM_CATEGORIES } from '../data/demoData'
import { formatNumber } from '../utils/formatters'

export function AllocationPage() {
  const navigate = useNavigate()
  const {
    centres,
    shelters,
    donations,
    requests,
    recommendations,
    approveRecommendation,
    dismissRecommendation,
    restoreDismissedRecommendations,
    dataViewMode,
    setDataViewMode,
  } = useWarmthGrid()

  const [selectedRecId, setSelectedRecId] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)

  const centreMap = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  )
  const shelterMap = useMemo(
    () => new Map(shelters.map((s) => [s.id, s])),
    [shelters],
  )

  const supplyVsDemand = useMemo(
    () =>
      ITEM_CATEGORIES.map((category) => {
        const available = donations
          .filter((d) => d.category === category)
          .reduce((sum, d) => sum + d.quantityAvailable, 0)
        const demand = requests
          .filter((r) => r.category === category && r.urgency !== 'fulfilled')
          .reduce(
            (sum, r) =>
              sum + Math.max(0, r.quantityRequested - r.quantityFulfilled),
            0,
          )
        return {
          category,
          available,
          demand,
          surplus: available - demand,
        }
      }),
    [donations, requests],
  )

  const activeRecommendations = useMemo(
    () => recommendations.filter((r) => r.status !== 'dismissed'),
    [recommendations],
  )
  const hasDismissed = useMemo(
    () => recommendations.some((r) => r.status === 'dismissed'),
    [recommendations],
  )

  const selectedRecommendation = useMemo(() => {
    if (activeRecommendations.length === 0) return null
    return (
      activeRecommendations.find((r) => r.id === selectedRecId) ??
      activeRecommendations[0]
    )
  }, [activeRecommendations, selectedRecId])

  const handleApprove = (recId: string) => {
    const target = recommendations.find((r) => r.id === recId)
    if (!target) return
    approveRecommendation(recId)
    const shelterName = shelterMap.get(target.shelterId)?.name ?? 'Shelter'
    setStatusNotice(
      `Approved sample allocation of ${target.recommendedUnits} ${target.category} for ${shelterName}. A pending delivery task has been staged in local demo state.`,
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Allocation Workspace"
        description="Compare available winter stock against open shelter demand, inspect deterministic pairing previews, and review explainability weights."
        badgeLabel="Heuristic Preview · No Live AI"
        actions={
          <Link to="/deliveries">
            <Button variant="outline" size="md">
              View Staged Deliveries
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {statusNotice ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-800"
        >
          <span>{statusNotice}</span>
          <div className="flex items-center gap-3">
            <Link
              to="/deliveries"
              className="text-xs font-semibold text-forest-800 underline"
            >
              View Staged Deliveries →
            </Link>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <DataStateGate
        mode={dataViewMode}
        onRestoreNormal={() => setDataViewMode('normal')}
        skeletonVariant="cards"
      >
        {/* Available Inventory vs Shelter Demand Matrix */}
        <Card>
          <CardHeader
            title="Inventory vs. Open Shelter Demand"
            subtitle="Live balance across sample collection centres and open shelter requests"
            action={
              <Badge tone="teal">
                <Scale className="h-3 w-3" aria-hidden="true" />
                Balance Check
              </Badge>
            }
          />
          <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {supplyVsDemand.map((row) => (
              <div
                key={row.category}
                className="rounded-xl border border-border-warm bg-canvas p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    {row.category}
                  </span>
                  <Badge tone={row.surplus >= 0 ? 'forest' : 'amber'}>
                    {row.surplus >= 0
                      ? `+${row.surplus} net`
                      : `${row.surplus} gap`}
                  </Badge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-surface p-2.5">
                    <p className="text-ink-subtle">Available Stock</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-forest-800">
                      {formatNumber(row.available)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface p-2.5">
                    <p className="text-ink-subtle">Shelter Demand</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-amber-700">
                      {formatNumber(row.demand)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Recommendations + Explainability Panel */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">
                Sample Allocation Recommendations (
                {activeRecommendations.length})
              </h2>
              <span className="text-xs text-ink-subtle">
                Click a card to inspect explainability breakdown
              </span>
            </div>

            {activeRecommendations.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="h-6 w-6" />}
                title="No pending allocation pairings"
                description={
                  hasDismissed
                    ? 'You dismissed the remaining sample pairings in this session. Restore dismissed recommendations or review shelter requests.'
                    : 'All current open shelter requests have been matched in this demonstration session.'
                }
                actionLabel={
                  hasDismissed ? 'Restore Dismissed Suggestions' : 'View Shelters'
                }
                onAction={() =>
                  hasDismissed
                    ? restoreDismissedRecommendations()
                    : navigate('/shelters')
                }
              />
            ) : (
              activeRecommendations.map((rec) => {
                const centre = centreMap.get(rec.centreId)
                const shelter = shelterMap.get(rec.shelterId)
                const isSelected = selectedRecommendation?.id === rec.id
                const isApproved = rec.status === 'approved'

                return (
                  <Card
                    key={rec.id}
                    className={`p-5 transition-all ${
                      isSelected
                        ? 'border-forest-600 ring-2 ring-forest-600/20'
                        : 'hover:border-forest-200'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`Inspect explainability for ${centre?.name} to ${shelter?.name}`}
                      onClick={() => setSelectedRecId(rec.id)}
                      className="block w-full cursor-pointer rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-600"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone="teal">{rec.category}</Badge>
                            <Badge tone={isApproved ? 'forest' : 'amber'}>
                              {isApproved
                                ? 'Staged in Demo'
                                : `Priority Score ${rec.priorityScore}/100`}
                            </Badge>
                          </div>
                          <h3 className="mt-2.5 text-base font-semibold text-ink">
                            {centre?.name} → {shelter?.name}
                          </h3>
                        </div>
                        <div className="text-right">
                          <p className="text-xl font-bold tabular-nums text-forest-800">
                            {rec.recommendedUnits} units
                          </p>
                          <p className="text-xs text-ink-subtle">
                            {rec.distanceKm.toFixed(1)} km route
                          </p>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
                        {rec.rationale}
                      </p>
                    </button>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-warm/80 pt-3">
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-subtle">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {centre?.district} to {shelter?.district}
                      </span>

                      <div className="flex items-center gap-2">
                        {!isApproved ? (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => dismissRecommendation(rec.id)}
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Dismiss
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleApprove(rec.id)}
                            >
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Stage Delivery (Demo)
                            </Button>
                          </>
                        ) : (
                          <Link to="/deliveries">
                            <Button variant="outline" size="sm">
                              <Package className="h-3.5 w-3.5" aria-hidden="true" />
                              Track Staged Run
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  </Card>
                )
              })
            )}
          </div>

          {/* Explainability Panel */}
          <div className="lg:col-span-5">
            <Card className="sticky top-24">
              <CardHeader
                title="Explainability Panel"
                subtitle="Transparent rule weights behind the selected recommendation"
                action={<Badge tone="neutral">Milestone 1 Heuristic</Badge>}
              />
              {selectedRecommendation ? (
                <div className="space-y-5 p-5">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950">
                    <div className="flex items-start gap-2">
                      <Info
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                        aria-hidden="true"
                      />
                      <p>
                        <strong>Transparent Prototype Engine:</strong> Scores in
                        Milestone 1 use deterministic local rules (urgency,
                        district proximity, stock coverage, and overnight
                        temperature). ML demand forecasting &amp; AWS optimization
                        are planned for Milestone 2+.
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                      Selected Pairing
                    </p>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {centreMap.get(selectedRecommendation.centreId)?.name} →{' '}
                      {shelterMap.get(selectedRecommendation.shelterId)?.name}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {selectedRecommendation.recommendedUnits} units of{' '}
                      {selectedRecommendation.category} · Total Score:{' '}
                      <strong className="text-forest-800">
                        {selectedRecommendation.priorityScore}/100
                      </strong>
                    </p>
                  </div>

                  <div className="space-y-3.5">
                    <ProgressBar
                      value={selectedRecommendation.scoreBreakdown.urgencyWeight}
                      max={35}
                      tone="amber"
                      label={`Urgency Severity (${selectedRecommendation.scoreBreakdown.urgencyWeight}/35 pts)`}
                      showPercent
                    />
                    <ProgressBar
                      value={selectedRecommendation.scoreBreakdown.proximityScore}
                      max={25}
                      tone="teal"
                      label={`Route Proximity (${selectedRecommendation.scoreBreakdown.proximityScore}/25 pts)`}
                      showPercent
                    />
                    <ProgressBar
                      value={selectedRecommendation.scoreBreakdown.inventoryFit}
                      max={25}
                      tone="forest"
                      label={`Inventory Coverage Fit (${selectedRecommendation.scoreBreakdown.inventoryFit}/25 pts)`}
                      showPercent
                    />
                    <ProgressBar
                      value={
                        selectedRecommendation.scoreBreakdown.weatherExposure
                      }
                      max={15}
                      tone="amber"
                      label={`Overnight Cold Exposure (${selectedRecommendation.scoreBreakdown.weatherExposure}/15 pts)`}
                      showPercent
                    />
                  </div>

                  <div className="rounded-xl border border-border-warm bg-canvas p-3.5 text-xs leading-relaxed text-ink-muted">
                    <p className="font-semibold text-ink">Decision Rationale</p>
                    <p className="mt-1">{selectedRecommendation.rationale}</p>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-sm text-ink-muted">
                  Select an allocation recommendation to view its scoring
                  weights and rationale.
                </div>
              )}
            </Card>
          </div>
        </div>
      </DataStateGate>
    </div>
  )
}
