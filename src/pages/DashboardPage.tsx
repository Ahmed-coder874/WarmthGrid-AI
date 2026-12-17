import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  HeartHandshake,
  PackageCheck,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { CategoryBarChart } from '../components/charts/CategoryBarChart'
import { TrendAreaChart } from '../components/charts/TrendAreaChart'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { DataStateGate } from '../components/ui/DataStateGate'
import { ProgressBar } from '../components/ui/ProgressBar'
import { StatCard } from '../components/ui/StatCard'
import { ANALYTICS_SNAPSHOTS, ITEM_CATEGORIES } from '../data/demoData'
import type { UrgencyLevel } from '../types/domain'
import { formatNumber, urgencyLabelMap, urgencyRank } from '../utils/formatters'

const URGENCY_TONE: Record<UrgencyLevel, 'danger' | 'amber' | 'teal' | 'forest'> = {
  critical: 'danger',
  high: 'amber',
  moderate: 'teal',
  fulfilled: 'forest',
}

export function DashboardPage() {
  const {
    donations,
    requests,
    shelters,
    volunteers,
    deliveries,
    activities,
    dataViewMode,
    setDataViewMode,
  } = useWarmthGrid()

  const shelterMap = useMemo(
    () => new Map(shelters.map((s) => [s.id, s])),
    [shelters],
  )

  const metrics = useMemo(() => {
    const totalDonations = donations.reduce((sum, d) => sum + d.quantityTotal, 0)
    const availableInventory = donations.reduce(
      (sum, d) => sum + d.quantityAvailable,
      0,
    )
    const openRequests = requests.filter((r) => r.urgency !== 'fulfilled')
    const criticalCount = openRequests.filter(
      (r) => r.urgency === 'critical',
    ).length
    const activeVolunteers = volunteers.filter(
      (v) => v.availability !== 'off_duty',
    ).length
    const completedDeliveries = deliveries.filter(
      (d) => d.status === 'completed',
    )
    const completedUnits = completedDeliveries.reduce(
      (sum, d) => sum + d.quantity,
      0,
    )

    return {
      totalDonations,
      availableInventory,
      openRequestsCount: openRequests.length,
      criticalCount,
      activeVolunteers,
      completedDeliveriesCount: completedDeliveries.length,
      completedUnits,
    }
  }, [donations, requests, volunteers, deliveries])

  const categoryInventory = useMemo(
    () =>
      ITEM_CATEGORIES.map((category, idx) => {
        const available = donations
          .filter((d) => d.category === category)
          .reduce((sum, d) => sum + d.quantityAvailable, 0)
        return {
          label: category,
          value: available,
          tone: idx % 3 === 0 ? ('forest' as const) : idx % 3 === 1 ? ('teal' as const) : ('amber' as const),
        }
      }),
    [donations],
  )

  const urgentRequirements = useMemo(
    () =>
      [...requests]
        .filter((r) => r.urgency !== 'fulfilled')
        .sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency))
        .slice(0, 4),
    [requests],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        description="Consolidated overview of winter donation stock, shelter requests, volunteer readiness, and delivery fulfillment."
        actions={
          <>
            <Link to="/donations">
              <Button variant="outline" size="md">
                Log Donation
              </Button>
            </Link>
            <Link to="/allocation">
              <Button variant="primary" size="md">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Smart Allocation
              </Button>
            </Link>
          </>
        }
      />

      <DataStateGate
        mode={dataViewMode}
        onRestoreNormal={() => setDataViewMode('normal')}
        skeletonVariant="cards"
      >
        {/* KPI Grid */}
        <section
          aria-label="Key coordination indicators"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
        >
          <StatCard
            label="Total Donations"
            value={formatNumber(metrics.totalDonations)}
            hint={`${donations.length} sample batches logged`}
            icon={<HeartHandshake className="h-5 w-5" />}
            tone="forest"
          />
          <StatCard
            label="Available Inventory"
            value={formatNumber(metrics.availableInventory)}
            hint="Unallocated units across 4 centres"
            icon={<PackageCheck className="h-5 w-5" />}
            tone="teal"
          />
          <StatCard
            label="Shelter Requests"
            value={metrics.openRequestsCount}
            hint={`${metrics.criticalCount} critical cold-weather needs`}
            icon={<Building2 className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            label="Active Volunteers"
            value={metrics.activeVolunteers}
            hint={`Out of ${volunteers.length} registered drivers`}
            icon={<Users className="h-5 w-5" />}
            tone="teal"
          />
          <StatCard
            label="Completed Deliveries"
            value={metrics.completedDeliveriesCount}
            hint={`${formatNumber(metrics.completedUnits)} units delivered in demo`}
            icon={<Truck className="h-5 w-5" />}
            tone="forest"
          />
        </section>

        {/* Charts Row */}
        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader
              title="Weekly Intake vs. Delivery Flow"
              subtitle="Sample 7-day demonstration throughput across all districts"
              action={
                <Link
                  to="/analytics"
                  className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
                >
                  Full Analytics
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            />
            <div className="p-5">
              <TrendAreaChart data={ANALYTICS_SNAPSHOTS['7d'].flowSeries} />
            </div>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader
              title="Available Stock by Category"
              subtitle="Reflects live demo registrations & allocations"
              action={
                <Link
                  to="/donations"
                  className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
                >
                  Inventory
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            />
            <div className="p-5">
              <CategoryBarChart items={categoryInventory} />
            </div>
          </Card>
        </section>

        {/* Urgent Requirements + Recent Activity */}
        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader
              title="Urgent Shelter Requirements"
              subtitle="Prioritized by severity and overnight temperature exposure"
              action={
                <Link
                  to="/shelters"
                  className="inline-flex items-center gap-1 text-xs font-medium text-forest-700 hover:underline"
                >
                  All Shelters
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              }
            />
            <div className="divide-y divide-border-warm/80">
              {urgentRequirements.map((req) => {
                const shelter = shelterMap.get(req.shelterId)
                const remaining = Math.max(
                  0,
                  req.quantityRequested - req.quantityFulfilled,
                )
                return (
                  <div key={req.id} className="space-y-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">
                            {shelter?.name ?? 'Partner Shelter'}
                          </span>
                          <Badge tone={URGENCY_TONE[req.urgency]} dot>
                            {urgencyLabelMap[req.urgency]}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-ink-muted">
                          {req.category} · {remaining} units still needed ·{' '}
                          <span className="font-medium text-ink">
                            Due {req.neededBy}
                          </span>
                        </p>
                      </div>
                      <Link to="/allocation">
                        <Button variant="outline" size="sm">
                          Match Stock
                        </Button>
                      </Link>
                    </div>
                    <ProgressBar
                      value={req.quantityFulfilled}
                      max={req.quantityRequested}
                      tone={req.urgency === 'critical' ? 'amber' : 'teal'}
                      label={`${req.quantityFulfilled} of ${req.quantityRequested} allocated`}
                      showPercent
                    />
                  </div>
                )
              })}
            </div>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader
              title="Recent Activity"
              subtitle="Updates live as you interact with Milestone 1 demo controls"
              action={
                <Activity className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
              }
            />
            <ul className="divide-y divide-border-warm/80">
              {activities.slice(0, 6).map((act) => (
                <li key={act.id} className="flex items-start gap-3 p-4">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      act.type === 'request'
                        ? 'bg-amber-50 text-amber-600'
                        : act.type === 'allocation'
                          ? 'bg-teal-50 text-teal-600'
                          : 'bg-forest-50 text-forest-700'
                    }`}
                    aria-hidden="true"
                  >
                    {act.type === 'request' ? (
                      <AlertCircle className="h-4 w-4" />
                    ) : act.type === 'delivery' ? (
                      <Truck className="h-4 w-4" />
                    ) : (
                      <HeartHandshake className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{act.title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{act.detail}</p>
                    <p className="mt-1 text-[11px] text-ink-subtle">
                      {act.timestampLabel}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      </DataStateGate>
    </div>
  )
}
