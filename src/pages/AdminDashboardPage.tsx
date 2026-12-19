import {
  Activity,
  Bell,
  Building2,
  ClipboardList,
  HeartHandshake,
  MessageSquare,
  PackageCheck,
  Truck,
  UserCircle,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { OperationalAnalyticsPanel } from '../components/dashboard/OperationalAnalyticsPanel'
import { OperationalDashboardPanel } from '../components/dashboard/OperationalDashboardPanel'
import { PageHeader } from '../components/layout/PageHeader'

const ADMIN_LINKS = [
  { to: '/admin/applications', title: 'Admin Applications', icon: ClipboardList },
  { to: '/admin/users', title: 'User Management', icon: Users },
  { to: '/donations', title: 'Donation Management', icon: HeartHandshake },
  { to: '/admin/centres', title: 'Collection Centre Management', icon: Building2 },
  { to: '/analytics', title: 'Impact Analytics', icon: PackageCheck },
  { to: '/allocation', title: 'Smart Allocation', icon: PackageCheck },
  { to: '/shelters', title: 'Shelter Management', icon: Building2 },
  { to: '/volunteers', title: 'Volunteer Management', icon: Users },
  { to: '/deliveries', title: 'Delivery Management', icon: Truck },
  { to: '/admin/activity', title: 'Activity Feed', icon: Activity },
  { to: '/admin/support', title: 'Support Management', icon: MessageSquare },
  { to: '/notifications', title: 'Notifications', icon: Bell },
  { to: '/profile', title: 'My Profile', icon: UserCircle },
]

export function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Admin Overview" description="Authorized operational snapshot and links to existing administrative workflows." badgeLabel="Cognito Admins group required" />
      <section aria-label="Admin management sections" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_LINKS.map(({ to, title, icon: Icon }) => <Link key={to} to={to} className="rounded-xl border border-border-warm bg-surface p-4 transition hover:border-forest-300 hover:bg-forest-50 focus-visible:outline-2 focus-visible:outline-forest-700"><span className="flex items-center gap-2 font-semibold text-ink"><Icon className="h-4 w-4 text-forest-700" aria-hidden="true" />{title}</span><span className="mt-3 inline-flex text-xs font-semibold text-forest-800 underline">Open section</span></Link>)}
      </section>
      <OperationalDashboardPanel />
      <OperationalAnalyticsPanel />
    </div>
  )
}
