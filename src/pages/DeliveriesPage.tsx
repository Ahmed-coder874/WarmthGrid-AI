import {
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Search,
  Truck,
  User,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { DataStateGate } from '../components/ui/DataStateGate'
import { EmptyState } from '../components/ui/EmptyState'
import { StatCard } from '../components/ui/StatCard'
import type { DeliveryStatus } from '../types/domain'
import { deliveryStatusLabelMap } from '../utils/formatters'

const DELIVERY_BADGE: Record<DeliveryStatus, 'amber' | 'teal' | 'forest'> = {
  pending: 'amber',
  assigned: 'teal',
  completed: 'forest',
}

const STEPS: { key: DeliveryStatus; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'completed', label: 'Completed' },
]

export function DeliveriesPage() {
  const {
    deliveries,
    centres,
    shelters,
    volunteers,
    completeDelivery,
    dataViewMode,
    setDataViewMode,
  } = useWarmthGrid()

  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryStatus>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  const centreMap = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  )
  const shelterMap = useMemo(
    () => new Map(shelters.map((s) => [s.id, s])),
    [shelters],
  )
  const volunteerMap = useMemo(
    () => new Map(volunteers.map((v) => [v.id, v])),
    [volunteers],
  )

  const counts = useMemo(
    () => ({
      all: deliveries.length,
      pending: deliveries.filter((d) => d.status === 'pending').length,
      assigned: deliveries.filter((d) => d.status === 'assigned').length,
      completed: deliveries.filter((d) => d.status === 'completed').length,
    }),
    [deliveries],
  )

  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return deliveries.filter((d) => {
      if (statusFilter !== 'all' && d.status !== statusFilter) return false
      if (!q) return true
      const shelter = shelterMap.get(d.shelterId)
      const centre = centreMap.get(d.centreId)
      return (
        d.trackingCode.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (shelter?.name.toLowerCase().includes(q) ?? false) ||
        (centre?.name.toLowerCase().includes(q) ?? false)
      )
    })
  }, [deliveries, statusFilter, searchQuery, shelterMap, centreMap])

  const handleMarkCompleted = (deliveryId: string, trackingCode: string) => {
    completeDelivery(deliveryId)
    setNotice(
      `Marked delivery ${trackingCode} as Completed in local Milestone 1 demo state and freed the assigned volunteer.`,
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Tracking"
        description="Monitor winter supply runs across Pending, Assigned, and Completed handoff stages."
        actions={
          <Link to="/volunteers">
            <Button variant="outline" size="md">
              Manage Volunteer Dispatch
            </Button>
          </Link>
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-800"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <DataStateGate
        mode={dataViewMode}
        onRestoreNormal={() => setDataViewMode('normal')}
        skeletonVariant="cards"
      >
        {/* Summary KPI Strip */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Pending Dispatch"
            value={counts.pending}
            hint="Staged at centres, awaiting courier"
            icon={<Clock className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            label="Assigned & In Progress"
            value={counts.assigned}
            hint="Volunteer claimed & en route"
            icon={<Truck className="h-5 w-5" />}
            tone="teal"
          />
          <StatCard
            label="Completed Runs"
            value={counts.completed}
            hint="Confirmed at partner shelters"
            icon={<CheckCircle2 className="h-5 w-5" />}
            tone="forest"
          />
          <Card className="flex flex-col justify-center bg-canvas p-5">
            <div className="flex items-start gap-2.5 text-xs text-ink-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              <p>
                <strong>Milestone 1 Notice:</strong> Delivery status transitions
                run in local demo memory. Live GPS telemetry &amp; shelter QR
                sign-off belong to Milestone 2+.
              </p>
            </div>
          </Card>
        </section>

        {/* Filter Controls */}
        <Card className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Filter deliveries by status"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { value: 'all', label: `All (${counts.all})` },
                  { value: 'pending', label: `Pending (${counts.pending})` },
                  { value: 'assigned', label: `Assigned (${counts.assigned})` },
                  { value: 'completed', label: `Completed (${counts.completed})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  aria-pressed={statusFilter === tab.value}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === tab.value
                      ? 'bg-forest-700 text-white'
                      : 'bg-surface-muted text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <label className="relative sm:w-64">
              <span className="sr-only">Search deliveries</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, shelter, or item..."
                className="h-9 w-full rounded-xl border border-border-warm bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-forest-600 focus:outline-none"
              />
            </label>
          </div>
        </Card>

        {/* Delivery Cards */}
        {filteredDeliveries.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-6 w-6" />}
            title="No deliveries match those filters"
            description="Adjust the delivery status tab or search term to view tracked winter relief runs."
            actionLabel="Show All Deliveries"
            onAction={() => {
              setStatusFilter('all')
              setSearchQuery('')
            }}
          />
        ) : (
          <div className="space-y-4">
            {filteredDeliveries.map((task) => {
              const centre = centreMap.get(task.centreId)
              const shelter = shelterMap.get(task.shelterId)
              const volunteer = task.volunteerId
                ? volunteerMap.get(task.volunteerId)
                : undefined
              const currentStepIdx = STEPS.findIndex((s) => s.key === task.status)

              return (
                <Card key={task.id} className="p-5">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-lg bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                          {task.trackingCode}
                        </span>
                        <Badge tone={DELIVERY_BADGE[task.status]} dot>
                          {deliveryStatusLabelMap[task.status]}
                        </Badge>
                        <Badge tone="neutral">
                          {task.quantity} {task.category}
                        </Badge>
                      </div>

                      <h3 className="flex flex-wrap items-center gap-1.5 text-base font-semibold text-ink">
                        <MapPin className="h-4 w-4 text-forest-700" aria-hidden="true" />
                        <span>{centre?.name}</span>
                        <span className="text-ink-subtle">→</span>
                        <span>{shelter?.name}</span>
                        <span className="text-xs font-normal text-ink-subtle">
                          ({task.distanceKm.toFixed(1)} km)
                        </span>
                      </h3>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {task.scheduledWindow}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5" aria-hidden="true" />
                          {volunteer
                            ? `${volunteer.name} (${volunteer.vehicleType})`
                            : 'Unassigned'}
                        </span>
                      </div>
                      {task.notes ? (
                        <p className="text-xs text-ink-subtle">{task.notes}</p>
                      ) : null}
                    </div>

                    {/* Stepper + Actions */}
                    <div className="flex flex-col items-start gap-3 lg:items-end">
                      <div
                        aria-label="Delivery stage progression"
                        className="flex items-center gap-2"
                      >
                        {STEPS.map((step, idx) => {
                          const reached = idx <= currentStepIdx
                          return (
                            <div
                              key={step.key}
                              className="flex items-center gap-2"
                            >
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                  reached
                                    ? 'bg-forest-700 text-white'
                                    : 'bg-surface-muted text-ink-subtle'
                                }`}
                              >
                                {step.label}
                              </span>
                              {idx < STEPS.length - 1 ? (
                                <span
                                  className={`h-0.5 w-4 ${
                                    idx < currentStepIdx
                                      ? 'bg-forest-600'
                                      : 'bg-border-warm'
                                  }`}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>
                          )
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        {task.status === 'pending' ? (
                          <Link to="/volunteers">
                            <Button variant="primary" size="sm">
                              Assign Volunteer
                            </Button>
                          </Link>
                        ) : null}

                        {task.status === 'assigned' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              handleMarkCompleted(task.id, task.trackingCode)
                            }
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Mark Completed (Demo)
                          </Button>
                        ) : null}

                        {task.status === 'completed' ? (
                          <span className="text-xs font-medium text-forest-700">
                            Updated {task.updatedAt}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </DataStateGate>
    </div>
  )
}
