import { CheckCircle2, Clock, Info, RefreshCw, Truck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../app/useAuth'
import {
  assignOperationalDelivery,
  completeOperationalDelivery,
  listAuthorizedDeliveries,
  listAuthorizedVolunteers,
  setOperationalVolunteerAvailability,
  unassignOperationalDelivery,
} from '../../lib/api'
import { toUserFacingError } from '../../lib/apiErrors'
import type { DeliveryStatus } from '../../types/domain'
import { deliveryStatusLabelMap } from '../../utils/formatters'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardHeader } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { LoadingSkeleton } from '../ui/LoadingSkeleton'
import { StatCard } from '../ui/StatCard'

type DeliveryRows = Awaited<ReturnType<typeof listAuthorizedDeliveries>>
type VolunteerRows = Awaited<ReturnType<typeof listAuthorizedVolunteers>>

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

export function OperationalDeliveryPanel() {
  const { user } = useAuth()
  const isAdmin = user?.groups.includes('Admins') ?? false
  const isVolunteer = user?.groups.includes('Volunteers') ?? false
  const canReadVolunteerProfiles = isAdmin || isVolunteer
  const roleKey = user?.groups.slice().sort().join(',') ?? ''
  const requestSequence = useRef(0)
  const [deliveries, setDeliveries] = useState<DeliveryRows>([])
  const [volunteers, setVolunteers] = useState<VolunteerRows>([])
  const [selectedVolunteer, setSelectedVolunteer] = useState<Record<string, string>>({})
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, string>>({})
  const [statusFilter, setStatusFilter] = useState<'all' | DeliveryStatus>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const sequence = ++requestSequence.current
    setLoading(true)
    setError(null)
    setDeliveries([])
    setVolunteers([])
    try {
      const [deliveryRows, volunteerRows] = await Promise.all([
        listAuthorizedDeliveries(),
        canReadVolunteerProfiles ? listAuthorizedVolunteers() : Promise.resolve([]),
      ])
      if (sequence !== requestSequence.current) return
      setDeliveries(deliveryRows)
      setVolunteers(volunteerRows)
    } catch (loadError) {
      if (sequence !== requestSequence.current) return
      setError(toUserFacingError(loadError, 'Unable to load authorized AWS delivery data.'))
    } finally {
      if (sequence === requestSequence.current) setLoading(false)
    }
  }, [canReadVolunteerProfiles])

  useEffect(() => {
    // Starts asynchronous AWS reads; state updates resolve after completion.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh()
    return () => { requestSequence.current += 1 }
  }, [refresh, roleKey, user?.id])

  const runAction = async (id: string, action: () => Promise<{ message: string }>) => {
    setBusyId(id)
    setError(null)
    setNotice(null)
    try {
      const result = await action()
      setNotice(result.message)
      await refresh()
    } catch (actionError) {
      setError(toUserFacingError(actionError, 'The AWS operation failed.'))
    } finally {
      setBusyId(null)
    }
  }

  const volunteerById = useMemo(
    () => new Map(volunteers.map((volunteer) => [volunteer.id, volunteer])),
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

  const filteredDeliveries = useMemo(
    () => deliveries.filter((d) => statusFilter === 'all' || d.status === statusFilter),
    [deliveries, statusFilter],
  )

  return (
    <div className="space-y-6" aria-label="AWS delivery and volunteer operations">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-muted">
          Only records authorized for your Cognito role are shown. All state transitions execute through AWS Lambda transactions.
        </p>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh Data
        </Button>
      </div>

      {notice ? (
        <div role="status" className="rounded-xl border border-forest-200 bg-forest-50 p-3 text-sm text-forest-800">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-semibold">Unable to load delivery or volunteer records</p>
          <p className="mt-1 text-xs">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void refresh()}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading ? (
        <LoadingSkeleton variant="cards" rows={3} />
      ) : !error ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Pending Dispatch"
              value={counts.pending}
              hint="Staged at centres, awaiting courier"
              icon={<Clock className="h-5 w-5" />}
              tone="amber"
            />
            <StatCard
              label="Assigned"
              value={counts.assigned}
              hint="Active volunteer delivery"
              icon={<Truck className="h-5 w-5" />}
              tone="teal"
            />
            <StatCard
              label="Completed"
              value={counts.completed}
              hint="Confirmed delivered in AWS"
              icon={<CheckCircle2 className="h-5 w-5" />}
              tone="forest"
            />
            <Card className="flex flex-col justify-center bg-canvas p-5">
              <div className="flex items-start gap-2.5 text-xs text-ink-muted">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                <p>
                  Live GPS telemetry, SMS/push alerts, and QR sign-off are not
                  yet implemented.
                </p>
              </div>
            </Card>
          </section>

          <Card>
            <CardHeader
              title="Authorized Deliveries"
              subtitle="Track delivery progression from Pending through Completed"
              action={
                <div role="group" aria-label="Filter deliveries by status" className="flex flex-wrap gap-1.5">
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
              }
            />
            <div className="p-5">
              {deliveries.length === 0 ? (
                <EmptyState
                  icon={<Truck className="h-6 w-6" />}
                  title="No delivery records yet"
                  description="Deliveries appear here once an administrator stages an allocation in AWS."
                />
              ) : filteredDeliveries.length === 0 ? (
                <EmptyState
                  icon={<Truck className="h-6 w-6" />}
                  title="No deliveries match this status"
                  description="Switch the status filter to inspect other authorized deliveries."
                  actionLabel="Show All"
                  onAction={() => setStatusFilter('all')}
                />
              ) : (
                <ul className="space-y-3">
                  {filteredDeliveries.map((delivery) => {
                    const volunteer = delivery.volunteerId ? volunteerById.get(delivery.volunteerId) : undefined
                    const chosenVol = selectedVolunteer[delivery.id]
                      ? volunteerById.get(selectedVolunteer[delivery.id])
                      : undefined
                    const exceedsCapacity = chosenVol ? delivery.quantity > chosenVol.maxUnitsCapacity : false
                    const currentStepIdx = STEPS.findIndex((s) => s.key === delivery.status)

                    return (
                      <li key={delivery.id} className="rounded-xl border border-border-warm bg-canvas p-4">
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-ink">
                                {delivery.trackingCode}
                              </span>
                              <Badge tone={DELIVERY_BADGE[delivery.status]} dot>
                                {deliveryStatusLabelMap[delivery.status]}
                              </Badge>
                              <Badge tone="neutral">
                                {delivery.quantity} {delivery.category}
                              </Badge>
                            </div>
                            <p className="text-xs text-ink-muted">
                              Centre {delivery.centreId} → Shelter {delivery.shelterId} · {delivery.scheduledWindow}
                            </p>
                            <p className="text-xs text-ink-subtle">
                              {volunteer
                                ? `Volunteer: ${volunteer.name}`
                                : delivery.volunteerId
                                  ? 'Assigned volunteer profile is restricted'
                                  : 'Unassigned'}
                            </p>
                          </div>

                          <div className="flex flex-col items-start gap-3 lg:items-end">
                            <div aria-label="Delivery stage progression" className="flex items-center gap-2">
                              {STEPS.map((step, idx) => (
                                <div key={step.key} className="flex items-center gap-2">
                                  <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                      idx <= currentStepIdx
                                        ? 'bg-forest-700 text-white'
                                        : 'bg-surface-muted text-ink-subtle'
                                    }`}
                                  >
                                    {step.label}
                                  </span>
                                  {idx < STEPS.length - 1 ? (
                                    <span
                                      className={`h-0.5 w-4 ${idx < currentStepIdx ? 'bg-forest-600' : 'bg-border-warm'}`}
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </div>
                              ))}
                            </div>

                            {isAdmin && delivery.status === 'pending' ? (
                              <div className="flex flex-col items-start gap-1.5 lg:items-end">
                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    aria-label={`Volunteer for ${delivery.trackingCode}`}
                                    className="h-9 rounded-lg border border-border-warm bg-white px-2 text-sm"
                                    value={selectedVolunteer[delivery.id] ?? ''}
                                    onChange={(event) =>
                                      setSelectedVolunteer((value) => ({
                                        ...value,
                                        [delivery.id]: event.target.value,
                                      }))
                                    }
                                  >
                                    <option value="">Select available volunteer</option>
                                    {volunteers
                                      .filter((item) => item.availability === 'available')
                                      .map((item) => (
                                        <option key={item.id} value={item.id}>
                                          {item.name} · capacity {item.maxUnitsCapacity}
                                        </option>
                                      ))}
                                  </select>
                                  <Button
                                    size="sm"
                                    disabled={busyId !== null || !selectedVolunteer[delivery.id] || exceedsCapacity}
                                    onClick={() =>
                                      void runAction(delivery.id, () =>
                                        assignOperationalDelivery(delivery.id, selectedVolunteer[delivery.id]),
                                      )
                                    }
                                  >
                                    {busyId === delivery.id ? 'Assigning…' : 'Assign Volunteer'}
                                  </Button>
                                </div>
                                {exceedsCapacity ? (
                                  <p className="text-[11px] font-medium text-amber-800">
                                    Selected volunteer capacity ({chosenVol?.maxUnitsCapacity}) is below delivery load ({delivery.quantity}).
                                  </p>
                                ) : null}
                              </div>
                            ) : null}

                            {isAdmin && delivery.status === 'assigned' ? (
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={busyId !== null}
                                  onClick={() =>
                                    void runAction(delivery.id, () =>
                                      unassignOperationalDelivery(delivery.id, 'Admin unassigned from delivery workspace'),
                                    )
                                  }
                                >
                                  Unassign
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={busyId !== null}
                                  onClick={() =>
                                    void runAction(delivery.id, () => completeOperationalDelivery(delivery.id))
                                  }
                                >
                                  Confirm Completion
                                </Button>
                              </div>
                            ) : null}

                            {isVolunteer && !isAdmin && delivery.status === 'assigned' ? (
                              <Button
                                size="sm"
                                disabled={busyId !== null}
                                onClick={() =>
                                  void runAction(delivery.id, () => completeOperationalDelivery(delivery.id))
                                }
                              >
                                Confirm Delivery Complete
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </Card>

          {isVolunteer && !isAdmin ? (
            <Card>
              <CardHeader
                title="My Volunteer Profile"
                subtitle="Manage your availability for upcoming assigned deliveries"
              />
              <div className="p-5">
                {volunteers.length === 0 ? (
                  <p className="text-sm text-ink-muted">
                    No volunteer profile is linked to your account in AWS yet. Contact an administrator to configure your vehicle capacity and profile.
                  </p>
                ) : (
                  volunteers.map((volunteer) => (
                    <div key={volunteer.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                      <span>
                        {volunteer.name} · {volunteer.vehicleType} · max {volunteer.maxUnitsCapacity} units · {volunteer.availability}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyId !== null || volunteer.availability === 'on_delivery'}
                        onClick={() =>
                          void runAction(volunteer.id, () =>
                            setOperationalVolunteerAvailability({
                              volunteerId: volunteer.id,
                              availability: volunteer.availability === 'off_duty' ? 'available' : 'off_duty',
                            }),
                          )
                        }
                      >
                        Set {volunteer.availability === 'off_duty' ? 'available' : 'off duty'}
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </Card>
          ) : null}

          {isAdmin ? (
            <Card>
              <CardHeader
                title="Volunteer Directory"
                subtitle="Vehicle capacity and availability updates run through the dispatch Lambda"
              />
              <div className="p-5">
                {volunteers.length === 0 ? (
                  <EmptyState
                    title="No volunteer profiles in AWS yet"
                    description="Approved volunteers will appear here once their volunteer profiles are created."
                  />
                ) : (
                  <ul className="divide-y divide-border-warm">
                    {volunteers.map((volunteer) => (
                      <li key={volunteer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div>
                          <p className="font-medium text-ink">{volunteer.name}</p>
                          <p className="text-xs text-ink-muted">
                            {volunteer.zone} · {volunteer.vehicleType} · {volunteer.maxUnitsCapacity} units · {volunteer.availability}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Vehicle type for ${volunteer.name}`}
                            className="h-9 rounded-lg border border-border-warm bg-white px-2 text-sm"
                            value={volunteer.vehicleType}
                            disabled={busyId !== null || volunteer.availability === 'on_delivery'}
                            onChange={(event) =>
                              void runAction(volunteer.id, () =>
                                setOperationalVolunteerAvailability({
                                  volunteerId: volunteer.id,
                                  availability: volunteer.availability as 'available' | 'off_duty',
                                  vehicleType: event.target.value as NonNullable<
                                    Parameters<typeof setOperationalVolunteerAvailability>[0]['vehicleType']
                                  >,
                                  maxUnitsCapacity: volunteer.maxUnitsCapacity,
                                }),
                              )
                            }
                          >
                            <option value="CargoVan">Cargo van</option>
                            <option value="Hatchback">Hatchback</option>
                            <option value="SUV">SUV</option>
                            <option value="ECargoBike">E-cargo bike</option>
                          </select>
                          <label className="sr-only" htmlFor={`capacity-${volunteer.id}`}>
                            Maximum units for {volunteer.name}
                          </label>
                          <input
                            id={`capacity-${volunteer.id}`}
                            className="h-9 w-24 rounded-lg border border-border-warm px-2 text-sm"
                            type="number"
                            min="1"
                            step="1"
                            value={capacityDrafts[volunteer.id] ?? String(volunteer.maxUnitsCapacity)}
                            disabled={busyId !== null || volunteer.availability === 'on_delivery'}
                            onChange={(event) =>
                              setCapacityDrafts((drafts) => ({
                                ...drafts,
                                [volunteer.id]: event.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              busyId !== null ||
                              volunteer.availability === 'on_delivery' ||
                              !/^\d+$/.test(capacityDrafts[volunteer.id] ?? String(volunteer.maxUnitsCapacity)) ||
                              Number(capacityDrafts[volunteer.id] ?? volunteer.maxUnitsCapacity) < 1
                            }
                            onClick={() =>
                              void runAction(volunteer.id, () =>
                                setOperationalVolunteerAvailability({
                                  volunteerId: volunteer.id,
                                  availability: volunteer.availability as 'available' | 'off_duty',
                                  maxUnitsCapacity: Number(
                                    capacityDrafts[volunteer.id] ?? volunteer.maxUnitsCapacity,
                                  ),
                                }),
                              )
                            }
                          >
                            Save capacity
                          </Button>
                          <Button
                            size="sm"
                            disabled={busyId !== null || volunteer.availability === 'on_delivery'}
                            onClick={() =>
                              void runAction(volunteer.id, () =>
                                setOperationalVolunteerAvailability({
                                  volunteerId: volunteer.id,
                                  availability: volunteer.availability === 'off_duty' ? 'available' : 'off_duty',
                                }),
                              )
                            }
                          >
                            Set {volunteer.availability === 'off_duty' ? 'available' : 'off duty'}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
