import {
  CheckCircle2,
  MapPin,
  Phone,
  Search,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { DataStateGate } from '../components/ui/DataStateGate'
import { EmptyState } from '../components/ui/EmptyState'
import type { VolunteerAvailability } from '../types/domain'
import { volunteerStatusLabelMap } from '../utils/formatters'

const STATUS_BADGE: Record<VolunteerAvailability, 'forest' | 'amber' | 'neutral'> = {
  available: 'forest',
  on_delivery: 'amber',
  off_duty: 'neutral',
}

export function VolunteersPage() {
  const {
    volunteers,
    deliveries,
    centres,
    shelters,
    assignVolunteerToDelivery,
    dataViewMode,
    setDataViewMode,
  } = useWarmthGrid()

  const [statusFilter, setStatusFilter] = useState<'all' | VolunteerAvailability>(
    'all',
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedVolunteerByDelivery, setSelectedVolunteerByDelivery] =
    useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<string | null>(null)

  const centreMap = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  )
  const shelterMap = useMemo(
    () => new Map(shelters.map((s) => [s.id, s])),
    [shelters],
  )

  const availableVolunteers = useMemo(
    () => volunteers.filter((v) => v.availability === 'available'),
    [volunteers],
  )

  const openDeliveries = useMemo(
    () => deliveries.filter((d) => d.status === 'pending'),
    [deliveries],
  )

  const filteredVolunteers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return volunteers.filter((vol) => {
      if (statusFilter !== 'all' && vol.availability !== statusFilter) {
        return false
      }
      if (!q) return true
      return (
        vol.name.toLowerCase().includes(q) ||
        vol.zone.toLowerCase().includes(q) ||
        vol.vehicleType.toLowerCase().includes(q)
      )
    })
  }, [volunteers, statusFilter, searchQuery])

  const handleAssign = (deliveryId: string) => {
    const chosenVolId =
      selectedVolunteerByDelivery[deliveryId] ?? availableVolunteers[0]?.id
    if (!chosenVolId) return
    const vol = volunteers.find((v) => v.id === chosenVolId)
    const del = deliveries.find((d) => d.id === deliveryId)
    if (!vol || !del) return

    const assigned = assignVolunteerToDelivery(deliveryId, chosenVolId)
    if (assigned) {
      setFeedback(
        `Assigned ${vol.name} (${vol.vehicleType}) to delivery ${del.trackingCode} in local Milestone 1 demo state. Automated SMS/push notifications are planned for Milestone 2+.`,
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Volunteers & Dispatch"
        description="Coordinate community drivers, inspect vehicle capacity and availability, and assign volunteers to pending shelter runs."
        actions={
          <Link to="/deliveries">
            <Button variant="outline" size="md">
              <Truck className="h-4 w-4" aria-hidden="true" />
              Track Deliveries
            </Button>
          </Link>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-800"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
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
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Volunteer Directory */}
          <div className="space-y-4 lg:col-span-7">
            <Card className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div
                  role="group"
                  aria-label="Filter volunteers by status"
                  className="flex flex-wrap gap-1.5"
                >
                  {(
                    [
                      { value: 'all', label: 'All' },
                      { value: 'available', label: 'Available' },
                      { value: 'on_delivery', label: 'On Delivery' },
                      { value: 'off_duty', label: 'Off Duty' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setStatusFilter(item.value)}
                      aria-pressed={statusFilter === item.value}
                      className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                        statusFilter === item.value
                          ? 'bg-forest-700 text-white'
                          : 'bg-surface-muted text-ink-muted hover:text-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <label className="relative sm:w-56">
                  <span className="sr-only">Search volunteers</span>
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search driver or zone..."
                    className="h-9 w-full rounded-xl border border-border-warm bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-forest-600 focus:outline-none"
                  />
                </label>
              </div>
            </Card>

            {filteredVolunteers.length === 0 ? (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title="No volunteers match this filter"
                description="Reset the availability filter or search query to view the full volunteer directory."
                actionLabel="Reset Filters"
                onAction={() => {
                  setStatusFilter('all')
                  setSearchQuery('')
                }}
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {filteredVolunteers.map((vol) => (
                  <Card key={vol.id} hover className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-ink">
                          {vol.name}
                        </h3>
                        <p className="text-xs text-ink-muted">
                          {vol.vehicleType} · Max {vol.maxUnitsCapacity} units
                        </p>
                      </div>
                      <Badge tone={STATUS_BADGE[vol.availability]} dot>
                        {volunteerStatusLabelMap[vol.availability]}
                      </Badge>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-ink-muted">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        Zone: {vol.zone}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {vol.phoneMasked}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-forest-700"
                          aria-hidden="true"
                        />
                        {vol.completedDeliveries} completed sample runs
                      </p>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Available Delivery Assignments */}
          <div className="lg:col-span-5">
            <Card>
              <CardHeader
                title="Available Delivery Assignments"
                subtitle="Assign an available volunteer to pending shelter runs"
                action={
                  <Badge tone="amber">{openDeliveries.length} Pending</Badge>
                }
              />
              <div className="space-y-4 p-5">
                {openDeliveries.length === 0 ? (
                  <EmptyState
                    icon={<UserCheck className="h-6 w-6" />}
                    title="All staged runs assigned"
                    description="Every pending delivery currently has a courier assigned. Stage a new run from Smart Allocation to test volunteer assignment."
                  />
                ) : (
                  openDeliveries.map((task) => {
                    const centre = centreMap.get(task.centreId)
                    const shelter = shelterMap.get(task.shelterId)
                    const selectedVolId =
                      selectedVolunteerByDelivery[task.id] ??
                      availableVolunteers[0]?.id ??
                      ''
                    const selectedVol = availableVolunteers.find(
                      (v) => v.id === selectedVolId,
                    )
                    const exceedsCapacity =
                      selectedVol && task.quantity > selectedVol.maxUnitsCapacity

                    return (
                      <div
                        key={task.id}
                        className="rounded-xl border border-border-warm bg-canvas p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-xs font-semibold text-teal-700">
                              {task.trackingCode}
                            </span>
                            <h3 className="mt-0.5 text-sm font-semibold text-ink">
                              {centre?.name} → {shelter?.name}
                            </h3>
                          </div>
                          <Badge tone="teal">{task.quantity} units</Badge>
                        </div>

                        <p className="mt-1.5 text-xs text-ink-muted">
                          {task.category} · {task.distanceKm.toFixed(1)} km ·{' '}
                          {task.scheduledWindow}
                        </p>

                        <div className="mt-3 space-y-2.5">
                          <label className="block text-xs font-medium text-ink">
                            Select Available Volunteer
                            <select
                              value={selectedVolId}
                              onChange={(e) =>
                                setSelectedVolunteerByDelivery((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              disabled={availableVolunteers.length === 0}
                              className="mt-1 h-9 w-full rounded-xl border border-border-warm bg-surface px-2.5 text-xs text-ink focus:border-forest-600 focus:outline-none"
                            >
                              {availableVolunteers.length === 0 ? (
                                <option value="">No volunteers available</option>
                              ) : (
                                availableVolunteers.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.name} — {v.vehicleType} (cap{' '}
                                    {v.maxUnitsCapacity})
                                  </option>
                                ))
                              )}
                            </select>
                          </label>

                          {exceedsCapacity ? (
                            <p className="text-[11px] font-medium text-amber-700">
                              Note: Load ({task.quantity}) exceeds this
                              vehicle&apos;s listed single-trip capacity (
                              {selectedVol.maxUnitsCapacity}).
                            </p>
                          ) : null}

                          <Button
                            variant="primary"
                            size="sm"
                            className="w-full"
                            disabled={availableVolunteers.length === 0}
                            onClick={() => handleAssign(task.id)}
                          >
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Assign Volunteer (Demo)
                          </Button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </Card>
          </div>
        </div>
      </DataStateGate>
    </div>
  )
}
