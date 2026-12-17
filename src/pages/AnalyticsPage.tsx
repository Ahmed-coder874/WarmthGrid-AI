import {
  Building2,
  Clock,
  Download,
  HeartHandshake,
  Lock,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useWarmthGrid } from '../app/useWarmthGrid'
import { CategoryBarChart } from '../components/charts/CategoryBarChart'
import { DonutChart } from '../components/charts/DonutChart'
import { TrendAreaChart } from '../components/charts/TrendAreaChart'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardHeader } from '../components/ui/Card'
import { DataStateGate } from '../components/ui/DataStateGate'
import { ProgressBar } from '../components/ui/ProgressBar'
import { StatCard } from '../components/ui/StatCard'
import { ANALYTICS_SNAPSHOTS, ITEM_CATEGORIES } from '../data/demoData'
import type { AnalyticsTimeframe } from '../types/domain'
import { formatNumber } from '../utils/formatters'

const SLICE_COLORS = [
  '#1B4332',
  '#2D6A4F',
  '#2A646F',
  '#3A7D89',
  '#D97706',
  '#B45309',
]

export function AnalyticsPage() {
  const { donations, volunteers, deliveries, dataViewMode, setDataViewMode } =
    useWarmthGrid()
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('7d')

  const snapshot = ANALYTICS_SNAPSHOTS[timeframe]

  const categorySlices = useMemo(
    () =>
      ITEM_CATEGORIES.map((category, idx) => ({
        label: category,
        value: donations
          .filter((d) => d.category === category)
          .reduce((sum, d) => sum + d.quantityTotal, 0),
        color: SLICE_COLORS[idx % SLICE_COLORS.length],
      })),
    [donations],
  )

  const volunteerContributions = useMemo(
    () =>
      [...volunteers]
        .sort((a, b) => b.completedDeliveries - a.completedDeliveries)
        .map((v, idx) => ({
          label: `${v.name} (${v.vehicleType})`,
          value: v.completedDeliveries,
          secondaryLabel: v.zone,
          tone:
            idx % 3 === 0
              ? ('forest' as const)
              : idx % 3 === 1
                ? ('teal' as const)
                : ('amber' as const),
        })),
    [volunteers],
  )

  const deliveryStatusSummary = useMemo(
    () => [
      {
        label: 'Completed Deliveries',
        value: deliveries.filter((d) => d.status === 'completed').length,
        tone: 'forest' as const,
      },
      {
        label: 'Assigned / In Transit',
        value: deliveries.filter((d) => d.status === 'assigned').length,
        tone: 'teal' as const,
      },
      {
        label: 'Pending Dispatch',
        value: deliveries.filter((d) => d.status === 'pending').length,
        tone: 'amber' as const,
      },
    ],
    [deliveries],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Impact Analytics"
        description="Demonstration reporting across winter donations, delivery turnaround, district shelter impact, and volunteer contributions."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Analytics timeframe selector"
              className="inline-flex rounded-xl border border-border-warm bg-surface p-1"
            >
              {(
                [
                  { value: '7d', label: '7 Days' },
                  { value: '30d', label: '30 Days' },
                  { value: 'season', label: 'Season' },
                ] as const
              ).map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTimeframe(item.value)}
                  aria-pressed={timeframe === item.value}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    timeframe === item.value
                      ? 'bg-forest-700 text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <Button
              variant="outline"
              size="md"
              disabled
              title="Cloud CSV/PDF reporting will be enabled in Milestone 2+"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export (Milestone 2)
            </Button>
          </div>
        }
      />

      <DataStateGate
        mode={dataViewMode}
        onRestoreNormal={() => setDataViewMode('normal')}
        skeletonVariant="cards"
      >
        {/* Top Metrics */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Donated Units"
            value={formatNumber(snapshot.totalDonatedUnits)}
            hint={snapshot.label}
            icon={<HeartHandshake className="h-5 w-5" />}
            tone="forest"
          />
          <StatCard
            label="Delivered Units"
            value={formatNumber(snapshot.totalDeliveredUnits)}
            hint={`${snapshot.fulfillmentRatePercent}% request fulfillment rate`}
            icon={<Truck className="h-5 w-5" />}
            tone="teal"
          />
          <StatCard
            label="People Supported (Est.)"
            value={formatNumber(snapshot.peopleSupportedEstimate)}
            hint="Illustrative sample shelter impact"
            icon={<Building2 className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            label="Avg Turnaround"
            value={`${snapshot.avgTurnaroundHours} hrs`}
            hint="Intake to shelter handoff (demo)"
            icon={<Clock className="h-5 w-5" />}
            tone="forest"
          />
        </section>

        {/* Donation & Delivery Charts */}
        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader
              title="Donation vs. Delivery Trajectory"
              subtitle={`Sample ${snapshot.label.toLowerCase()} flow metrics`}
              action={
                <Badge tone="teal">
                  <TrendingUp className="h-3 w-3" aria-hidden="true" />
                  {snapshot.fulfillmentRatePercent}% Fulfilled
                </Badge>
              }
            />
            <div className="p-5">
              <TrendAreaChart data={snapshot.flowSeries} />
            </div>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader
              title="Donations by Winter Category"
              subtitle="Share of logged demonstration batch totals"
            />
            <div className="p-5">
              <DonutChart
                slices={categorySlices}
                centerLabel="Total Units"
                ariaLabel="Donated winter units by category"
              />
            </div>
          </Card>
        </section>

        {/* Shelter Impact & Volunteer Contributions */}
        <section className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader
              title="District Shelter Impact"
              subtitle="Sample regional distribution and estimated warm support"
            />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="border-b border-border-warm bg-surface-muted/60 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  <tr>
                    <th className="px-5 py-3">District</th>
                    <th className="px-4 py-3 text-right">Shelters</th>
                    <th className="px-4 py-3 text-right">Units Delivered</th>
                    <th className="px-4 py-3">Fulfillment</th>
                    <th className="px-5 py-3 text-right">People Warm (Est.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-warm/80">
                  {snapshot.districtBreakdown.map((row) => (
                    <tr key={row.district}>
                      <td className="px-5 py-3.5 font-semibold text-ink">
                        {row.district}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-ink-muted">
                        {row.sheltersServed}
                      </td>
                      <td className="px-4 py-3.5 text-right font-medium tabular-nums text-ink">
                        {formatNumber(row.unitsDelivered)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="w-28">
                          <ProgressBar
                            value={row.fulfillmentRate}
                            max={100}
                            tone="forest"
                            showPercent
                          />
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-teal-700">
                        {formatNumber(row.estimatedPeopleWarm)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-6 lg:col-span-5">
            <Card>
              <CardHeader
                title="Volunteer Contributions"
                subtitle="Completed sample delivery runs per courier"
                action={
                  <Users className="h-4 w-4 text-ink-subtle" aria-hidden="true" />
                }
              />
              <div className="p-5">
                <CategoryBarChart
                  items={volunteerContributions}
                  unitSuffix="runs"
                />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Current Delivery Queue Mix"
                subtitle="Live snapshot of Milestone 1 demo delivery states"
              />
              <div className="p-5">
                <CategoryBarChart
                  items={deliveryStatusSummary}
                  unitSuffix="tasks"
                />
              </div>
            </Card>
          </div>
        </section>
      </DataStateGate>
    </div>
  )
}
