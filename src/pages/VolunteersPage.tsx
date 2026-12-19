import { Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { OperationalDeliveryPanel } from '../components/deliveries/OperationalDeliveryPanel'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'

export function VolunteersPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Volunteers & Dispatch"
        description="Manage authorized volunteer profiles, availability, vehicle capacities, and pending delivery assignments in AWS."
        badgeLabel="AWS Live Data"
        badgeTone="forest"
        actions={
          <Link to="/deliveries">
            <Button variant="outline" size="md">
              <Truck className="h-4 w-4" aria-hidden="true" />
              Track Deliveries
            </Button>
          </Link>
        }
      />

      <OperationalDeliveryPanel />
    </div>
  )
}
