import { Link } from 'react-router-dom'
import { useAuth } from '../app/useAuth'
import { OperationalDeliveryPanel } from '../components/deliveries/OperationalDeliveryPanel'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'

export function DeliveriesPage() {
  const { user } = useAuth()
  const canOpenVolunteers = user?.groups.some((group) => ['Admins', 'Volunteers'].includes(group)) ?? false

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Tracking"
        description="Monitor authorized AWS winter supply runs across Pending, Assigned, and Completed handoff stages."
        badgeLabel="AWS Live Data"
        badgeTone="forest"
        actions={
          canOpenVolunteers ? (
            <Link to="/volunteers">
              <Button variant="outline" size="md">
                Manage Volunteer Dispatch
              </Button>
            </Link>
          ) : null
        }
      />

      <OperationalDeliveryPanel />
    </div>
  )
}
