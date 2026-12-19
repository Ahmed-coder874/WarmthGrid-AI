import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { OperationalAllocationPanel } from '../components/allocation/OperationalAllocationPanel'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'

export function AllocationPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Allocation Workspace"
        description="Compare live AWS winter stock against open shelter demand and inspect deterministic scoring explanations."
        badgeLabel="AWS Rule-Based Engine"
        badgeTone="forest"
        actions={
          <Link to="/deliveries">
            <Button variant="outline" size="md">
              View Staged Deliveries
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      <OperationalAllocationPanel />
    </div>
  )
}
