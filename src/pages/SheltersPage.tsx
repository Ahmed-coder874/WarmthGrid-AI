import {
  Building2,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  ThermometerSnowflake,
  User,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { DataStateGate } from '../components/ui/DataStateGate'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { ProgressBar } from '../components/ui/ProgressBar'
import { ITEM_CATEGORIES } from '../data/demoData'
import type { ItemCategory, UrgencyLevel } from '../types/domain'
import {
  parsePositiveInteger,
  urgencyLabelMap,
  urgencyRank,
} from '../utils/formatters'

const URGENCY_BADGE: Record<UrgencyLevel, 'danger' | 'amber' | 'teal' | 'forest'> = {
  critical: 'danger',
  high: 'amber',
  moderate: 'teal',
  fulfilled: 'forest',
}

export function SheltersPage() {
  const {
    shelters,
    requests,
    addShelterRequest,
    dataViewMode,
    setDataViewMode,
  } = useWarmthGrid()

  const [urgencyFilter, setUrgencyFilter] = useState<'all' | UrgencyLevel>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Request registration form state
  const [shelterId, setShelterId] = useState(shelters[0]?.id ?? 'shl-hope')
  const [category, setCategory] = useState<ItemCategory>('Thermal Blankets')
  const [quantityRequested, setQuantityRequested] = useState('40')
  const [urgency, setUrgency] = useState<'critical' | 'high' | 'moderate'>('high')
  const [neededBy, setNeededBy] = useState('Tonight, 21:00')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)

  const shelterMap = useMemo(
    () => new Map(shelters.map((s) => [s.id, s])),
    [shelters],
  )

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return [...requests]
      .filter((req) => {
        if (urgencyFilter !== 'all' && req.urgency !== urgencyFilter) {
          return false
        }
        if (!q) return true
        const shelter = shelterMap.get(req.shelterId)
        return (
          req.category.toLowerCase().includes(q) ||
          req.notes.toLowerCase().includes(q) ||
          (shelter?.name.toLowerCase().includes(q) ?? false) ||
          (shelter?.district.toLowerCase().includes(q) ?? false)
        )
      })
      .sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency))
  }, [requests, urgencyFilter, searchQuery, shelterMap])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const qtyCheck = parsePositiveInteger(quantityRequested, 1000)
    if (qtyCheck.error !== null) {
      setFormError(qtyCheck.error)
      return
    }
    const qty = qtyCheck.value
    if (!neededBy.trim()) {
      setFormError('Please provide a target needed-by timeframe.')
      return
    }

    addShelterRequest({
      shelterId,
      category,
      quantityRequested: qty,
      urgency,
      neededBy,
      notes,
    })

    const shelterName = shelterMap.get(shelterId)?.name ?? 'Shelter'
    setFormError(null)
    setSuccessNotice(
      `Submitted ${urgency} request for ${qty} ${category} at ${shelterName} (Milestone 1 demo state).`,
    )
    setQuantityRequested('40')
    setNeededBy('Tonight, 21:00')
    setNotes('')
    setIsModalOpen(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shelters & Resource Requests"
        description="Directory of partner warming shelters, bed occupancy, cold-weather exposure indicators, and prioritized winter supply requests."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null)
              setIsModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Register Request (Demo)
          </Button>
        }
      />

      {successNotice ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-forest-200 bg-forest-50 px-4 py-3 text-sm text-forest-800"
        >
          <span>{successNotice}</span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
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
        {/* Shelter Directory */}
        <section aria-label="Shelter directory">
          <h2 className="mb-3 text-base font-semibold text-ink">
            Partner Shelter Directory
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {shelters.map((shelter) => {
              const openCount = requests.filter(
                (r) => r.shelterId === shelter.id && r.urgency !== 'fulfilled',
              ).length
              return (
                <Card key={shelter.id} hover className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-ink">
                          {shelter.name}
                        </h3>
                        <p className="text-xs text-ink-subtle">
                          {shelter.district}
                        </p>
                      </div>
                    </div>
                    <Badge tone={shelter.overnightTempC <= -5 ? 'amber' : 'teal'}>
                      <ThermometerSnowflake className="h-3 w-3" aria-hidden="true" />
                      {shelter.overnightTempC}°C
                    </Badge>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-ink-muted">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {shelter.address}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Coordinator: {shelter.contactName}
                    </p>
                  </div>

                  <div className="mt-4">
                    <ProgressBar
                      value={shelter.currentOccupancy}
                      max={shelter.bedCapacity}
                      tone={
                        shelter.currentOccupancy / shelter.bedCapacity >= 0.9
                          ? 'amber'
                          : 'forest'
                      }
                      label={`Beds: ${shelter.currentOccupancy}/${shelter.bedCapacity}`}
                      showPercent
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-border-warm/70 pt-2.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-medium text-forest-700">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Verified NGO Partner
                    </span>
                    <span className="font-semibold text-ink">
                      {openCount} open {openCount === 1 ? 'need' : 'needs'}
                    </span>
                  </div>
                </Card>
              )
            })}
          </div>
        </section>

        {/* Request Filters */}
        <Card className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Filter requests by urgency"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { value: 'all', label: 'All Requests' },
                  { value: 'critical', label: 'Critical' },
                  { value: 'high', label: 'High Priority' },
                  { value: 'moderate', label: 'Moderate' },
                  { value: 'fulfilled', label: 'Fulfilled' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setUrgencyFilter(tab.value)}
                  aria-pressed={urgencyFilter === tab.value}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    urgencyFilter === tab.value
                      ? 'bg-forest-700 text-white'
                      : 'bg-surface-muted text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <label className="relative sm:w-64">
              <span className="sr-only">Search shelter requests</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shelter or item..."
                className="h-9 w-full rounded-xl border border-border-warm bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-forest-600 focus:outline-none"
              />
            </label>
          </div>
        </Card>

        {/* Requirements List */}
        {filteredRequests.length === 0 ? (
          <EmptyState
            title="No shelter requests match those filters"
            description="Try clearing your urgency filter or search query to inspect all demonstration shelter requests."
            actionLabel="Show All Requests"
            onAction={() => {
              setUrgencyFilter('all')
              setSearchQuery('')
            }}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredRequests.map((req) => {
              const shelter = shelterMap.get(req.shelterId)
              const remaining = Math.max(
                0,
                req.quantityRequested - req.quantityFulfilled,
              )
              return (
                <Card key={req.id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-ink">
                          {req.category}
                        </h3>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {shelter?.name} · {shelter?.district}
                        </p>
                      </div>
                      <Badge tone={URGENCY_BADGE[req.urgency]} dot>
                        {urgencyLabelMap[req.urgency]}
                      </Badge>
                    </div>

                    <p className="mt-3 text-sm text-ink-muted">{req.notes}</p>

                    <div className="mt-4">
                      <ProgressBar
                        value={req.quantityFulfilled}
                        max={req.quantityRequested}
                        tone={
                          req.urgency === 'fulfilled'
                            ? 'forest'
                            : req.urgency === 'critical'
                              ? 'amber'
                              : 'teal'
                        }
                        label={`${req.quantityFulfilled} of ${req.quantityRequested} units allocated`}
                        showPercent
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border-warm/80 pt-3 text-xs">
                    <span className="text-ink-subtle">
                      Target: <strong className="text-ink">{req.neededBy}</strong>{' '}
                      · Remaining: <strong className="text-ink">{remaining}</strong>
                    </span>
                    {req.urgency !== 'fulfilled' ? (
                      <Link to="/allocation">
                        <Button variant="outline" size="sm">
                          Open Smart Allocation
                        </Button>
                      </Link>
                    ) : (
                      <span className="font-medium text-forest-700">
                        Fulfilled in demo
                      </span>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </DataStateGate>

      {/* Register Shelter Request Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Register Shelter Resource Request (Demo)"
        subtitle="Adds a prioritized shelter request to local browser state. Shelter auth & backend APIs are planned for Milestone 2+."
      >
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {formError}
            </div>
          ) : null}

          <label className="block text-xs font-medium text-ink">
            Partner Shelter
            <select
              value={shelterId}
              onChange={(e) => setShelterId(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
            >
              {shelters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.district})
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink">
              Resource Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-ink">
              Urgency Level
              <select
                value={urgency}
                onChange={(e) =>
                  setUrgency(
                    e.target.value as 'critical' | 'high' | 'moderate',
                  )
                }
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              >
                <option value="critical">Critical (Immediate Cold Exposure)</option>
                <option value="high">High Priority</option>
                <option value="moderate">Moderate</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink">
              Units Needed *
              <input
                type="number"
                min={1}
                max={1000}
                required
                value={quantityRequested}
                onChange={(e) => setQuantityRequested(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm tabular-nums text-ink focus:border-forest-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-ink">
              Needed By *
              <input
                type="text"
                required
                value={neededBy}
                onChange={(e) => setNeededBy(e.target.value)}
                placeholder="e.g., Tonight, 21:00"
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-ink">
            Operational Context / Sizing Notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Overflow family cots opening before midnight"
              className="mt-1.5 w-full rounded-xl border border-border-warm bg-canvas p-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-border-warm pt-4">
            <Button variant="ghost" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Submit Demo Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
