import { Building2, MapPin, Clock } from 'lucide-react'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { OperationalDonationInventory } from '../components/donations/OperationalDonationInventory'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Card, CardHeader } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSkeleton } from '../components/ui/LoadingSkeleton'
import { ProgressBar } from '../components/ui/ProgressBar'
import { formatNumber } from '../utils/formatters'

export function ShelterInventoryPage() {
  const {
    operationalCentres,
    operationalCentresLoading,
    operationalCentresError,
  } = useWarmthGrid()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shelter Inventory"
        description="Read-only operational view of available winter supplies across collection centres. Individual donor names are masked by the backend."
        badgeLabel="Authorized Inventory"
        badgeTone="teal"
      />

      <Card>
        <CardHeader
          title="Collection Centres"
          subtitle="Current capacity utilization across active centres."
        />
        <div className="p-5">
          {operationalCentresLoading ? (
            <LoadingSkeleton variant="cards" rows={2} />
          ) : operationalCentresError ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              {operationalCentresError}
            </div>
          ) : operationalCentres.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-6 w-6" />}
              title="No collection centres configured"
              description="Inventory hubs will appear here once an administrator registers a collection centre."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {operationalCentres.map((centre) => (
                <div
                  key={centre.id}
                  className="rounded-xl border border-border-warm bg-canvas p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">{centre.name}</span>
                    <Badge tone={centre.status === 'near_capacity' ? 'amber' : 'forest'}>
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
                  </div>
                  <div className="mt-3">
                    <ProgressBar
                      value={centre.capacityUsed}
                      max={centre.capacityMax}
                      tone={centre.status === 'near_capacity' ? 'amber' : 'teal'}
                      label={`${formatNumber(centre.capacityUsed)} / ${formatNumber(centre.capacityMax)} units`}
                      showPercent
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <OperationalDonationInventory />
    </div>
  )
}
