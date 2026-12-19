import { OperationalAnalyticsPanel } from '../components/dashboard/OperationalAnalyticsPanel'
import { PageHeader } from '../components/layout/PageHeader'

export function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Impact Analytics"
        description="Live operational totals calculated directly from authorized AWS donation, request, allocation, delivery, and volunteer records."
        badgeLabel="Admins Only · AWS Live Data"
        badgeTone="forest"
      />

      <OperationalAnalyticsPanel />
    </div>
  )
}
