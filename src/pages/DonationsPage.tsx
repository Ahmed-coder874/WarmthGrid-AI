import { Clock, MapPin, Package, Plus, Search, User } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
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
import type { ItemCategory, ItemCondition } from '../types/domain'
import { formatNumber, parsePositiveInteger } from '../utils/formatters'

const CONDITION_TONE: Record<ItemCondition, 'forest' | 'teal' | 'neutral'> = {
  New: 'forest',
  'Like New': 'teal',
  'Inspected Good': 'neutral',
}

export function DonationsPage() {
  const {
    centres,
    donations,
    addDonation,
    dataViewMode,
    setDataViewMode,
  } = useWarmthGrid()

  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [selectedCentre, setSelectedCentre] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Registration form state
  const [donorName, setDonorName] = useState('')
  const [donorType, setDonorType] = useState<
    'Individual' | 'Corporate' | 'Community Drive'
  >('Community Drive')
  const [category, setCategory] = useState<ItemCategory>('Winter Coats')
  const [itemLabel, setItemLabel] = useState('')
  const [quantity, setQuantity] = useState('25')
  const [condition, setCondition] = useState<ItemCondition>('New')
  const [sizeSummary, setSizeSummary] = useState('Assorted Adult')
  const [centreId, setCentreId] = useState(centres[0]?.id ?? 'ctr-northgate')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [successNotice, setSuccessNotice] = useState<string | null>(null)

  const centreMap = useMemo(
    () => new Map(centres.map((c) => [c.id, c])),
    [centres],
  )

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const cat of ITEM_CATEGORIES) {
      counts.set(
        cat,
        donations
          .filter((d) => d.category === cat)
          .reduce((sum, d) => sum + d.quantityAvailable, 0),
      )
    }
    return counts
  }, [donations])

  const filteredDonations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return donations.filter((batch) => {
      if (selectedCategory !== 'All' && batch.category !== selectedCategory) {
        return false
      }
      if (selectedCentre !== 'All' && batch.centreId !== selectedCentre) {
        return false
      }
      if (!q) return true
      return (
        batch.donorName.toLowerCase().includes(q) ||
        batch.itemLabel.toLowerCase().includes(q) ||
        batch.category.toLowerCase().includes(q)
      )
    })
  }, [donations, selectedCategory, selectedCentre, searchQuery])

  const clearFilters = () => {
    setSelectedCategory('All')
    setSelectedCentre('All')
    setSearchQuery('')
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!donorName.trim()) {
      setFormError('Please enter a donor or organization name.')
      return
    }
    if (!itemLabel.trim()) {
      setFormError('Please describe the donated items.')
      return
    }
    const qtyCheck = parsePositiveInteger(quantity, 2000)
    if (qtyCheck.error !== null) {
      setFormError(qtyCheck.error)
      return
    }
    const parsedQty = qtyCheck.value
    const chosenCentre = centreMap.get(centreId)
    if (chosenCentre) {
      const remainingCap = Math.max(
        0,
        chosenCentre.capacityMax - chosenCentre.capacityUsed,
      )
      if (parsedQty > remainingCap) {
        setFormError(
          `${chosenCentre.name} has ${formatNumber(remainingCap)} units of remaining capacity. Please reduce quantity or select another centre.`,
        )
        return
      }
    }

    addDonation({
      donorName,
      donorType,
      category,
      itemLabel,
      quantity: parsedQty,
      condition,
      sizeSummary,
      centreId,
      notes,
    })

    setFormError(null)
    setSuccessNotice(
      `Registered ${parsedQty} ${category} from ${donorName.trim()} into local Milestone 1 demo inventory.`,
    )
    setDonorName('')
    setItemLabel('')
    setQuantity('25')
    setSizeSummary('Assorted Adult')
    setNotes('')
    setIsModalOpen(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Donations & Collection Centres"
        description="Inspect winter relief inventory by category, monitor collection centre storage capacity, and register sample donation batches."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setFormError(null)
              setIsModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Register Donation (Demo)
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
        {/* Collection Centres */}
        <section aria-label="Collection centres">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink">
              Collection Centres
            </h2>
            <span className="text-xs text-ink-subtle">
              Click a centre to filter inventory
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {centres.map((centre) => {
              const selected = selectedCentre === centre.id
              return (
                <button
                  key={centre.id}
                  type="button"
                  onClick={() =>
                    setSelectedCentre(selected ? 'All' : centre.id)
                  }
                  aria-pressed={selected}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-forest-600 bg-forest-50/40 ring-2 ring-forest-600/20'
                      : 'border-border-warm bg-surface shadow-[var(--shadow-card)] hover:border-forest-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {centre.name}
                    </span>
                    <Badge
                      tone={centre.status === 'near_capacity' ? 'amber' : 'forest'}
                    >
                      {centre.status === 'near_capacity' ? 'Near Cap' : 'Open'}
                    </Badge>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-ink-muted">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {centre.address}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {centre.operatingHours}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Lead: {centre.leadName}
                    </p>
                  </div>
                  <div className="mt-4">
                    <ProgressBar
                      value={centre.capacityUsed}
                      max={centre.capacityMax}
                      tone={centre.status === 'near_capacity' ? 'amber' : 'teal'}
                      label={`${formatNumber(centre.capacityUsed)} / ${formatNumber(centre.capacityMax)} units`}
                      showPercent
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        {/* Item Categories & Search */}
        <Card className="p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filter by item category"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                aria-pressed={selectedCategory === 'All'}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  selectedCategory === 'All'
                    ? 'bg-forest-700 text-white'
                    : 'bg-surface-muted text-ink-muted hover:text-ink'
                }`}
              >
                All Categories
              </button>
              {ITEM_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    aria-pressed={active}
                    className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'bg-forest-700 text-white'
                        : 'bg-surface-muted text-ink-muted hover:text-ink'
                    }`}
                  >
                    {cat} ({formatNumber(categoryCounts.get(cat) ?? 0)})
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="relative flex-1 sm:w-64">
                <span className="sr-only">Search donation inventory</span>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search donor or item..."
                  className="h-9 w-full rounded-xl border border-border-warm bg-canvas pr-3 pl-9 text-sm text-ink placeholder:text-ink-subtle focus:border-forest-600 focus:outline-none"
                />
              </label>

              {selectedCentre !== 'All' ||
              selectedCategory !== 'All' ||
              searchQuery ? (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Reset Filters
                </Button>
              ) : null}
            </div>
          </div>
        </Card>

        {/* Donation Inventory Table */}
        {filteredDonations.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="No matching donation batches"
            description="Adjust your category pill, collection centre filter, or search text to view available inventory."
            actionLabel="Clear Filters"
            onAction={clearFilters}
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-border-warm bg-surface-muted/60 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  <tr>
                    <th className="px-5 py-3.5">Item &amp; Donor</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Condition &amp; Sizes</th>
                    <th className="px-4 py-3.5">Collection Centre</th>
                    <th className="px-4 py-3.5 text-right">Available / Total</th>
                    <th className="px-5 py-3.5 text-right">Logged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm/80">
                  {filteredDonations.map((batch) => {
                    const centre = centreMap.get(batch.centreId)
                    return (
                      <tr
                        key={batch.id}
                        className="transition hover:bg-canvas/70"
                      >
                        <td className="px-5 py-4">
                          <p className="font-semibold text-ink">
                            {batch.itemLabel}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {batch.donorName} · {batch.donorType}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <Badge tone="teal">{batch.category}</Badge>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-col items-start gap-1">
                            <Badge tone={CONDITION_TONE[batch.condition]}>
                              {batch.condition}
                            </Badge>
                            <span className="text-xs text-ink-subtle">
                              {batch.sizeSummary}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-xs text-ink-muted">
                          <p className="font-medium text-ink">
                            {centre?.name ?? 'Unknown Centre'}
                          </p>
                          <p>{centre?.district}</p>
                        </td>
                        <td className="px-4 py-4 text-right tabular-nums">
                          <span className="font-semibold text-forest-800">
                            {formatNumber(batch.quantityAvailable)}
                          </span>
                          <span className="text-ink-subtle">
                            {' '}
                            / {formatNumber(batch.quantityTotal)}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right text-xs text-ink-subtle">
                          {batch.loggedAt}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </DataStateGate>

      {/* Register Donation Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Register Winter Donation (Demo)"
        subtitle="Adds a sample inventory batch to local browser memory. Persistent DB sync is planned in Milestone 2."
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

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink">
              Donor or Organization Name *
              <input
                type="text"
                required
                value={donorName}
                onChange={(e) => setDonorName(e.target.value)}
                placeholder="e.g., Maplewood Community Guild"
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-ink">
              Donor Type
              <select
                value={donorType}
                onChange={(e) =>
                  setDonorType(
                    e.target.value as
                      | 'Individual'
                      | 'Corporate'
                      | 'Community Drive',
                  )
                }
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              >
                <option value="Community Drive">Community Drive</option>
                <option value="Corporate">Corporate</option>
                <option value="Individual">Individual</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-ink">
              Item Category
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
              Collection Centre
              <select
                value={centreId}
                onChange={(e) => setCentreId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              >
                {centres.map((ctr) => {
                  const freeCap = Math.max(0, ctr.capacityMax - ctr.capacityUsed)
                  return (
                    <option key={ctr.id} value={ctr.id}>
                      {ctr.name} ({formatNumber(freeCap)} cap free)
                    </option>
                  )
                })}
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-ink">
            Item Description *
            <input
              type="text"
              required
              value={itemLabel}
              onChange={(e) => setItemLabel(e.target.value)}
              placeholder="e.g., Insulated Winter Parkas (Waterproof)"
              className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-medium text-ink">
              Quantity (Units) *
              <input
                type="number"
                min={1}
                max={2000}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm tabular-nums text-ink focus:border-forest-600 focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-ink">
              Condition
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ItemCondition)}
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              >
                <option value="New">New</option>
                <option value="Like New">Like New</option>
                <option value="Inspected Good">Inspected Good</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-ink">
              Size Range
              <input
                type="text"
                value={sizeSummary}
                onChange={(e) => setSizeSummary(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-border-warm bg-canvas px-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-ink">
            Intake Notes (Optional)
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Packaging, storage shelf, or special sorting notes"
              className="mt-1.5 w-full rounded-xl border border-border-warm bg-canvas p-3 text-sm text-ink focus:border-forest-600 focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-border-warm pt-4">
            <Button
              variant="ghost"
              onClick={() => setIsModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Add to Demo Inventory
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
