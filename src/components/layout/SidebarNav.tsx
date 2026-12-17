import {
  BarChart3,
  Building2,
  HeartHandshake,
  Home,
  LayoutDashboard,
  Lock,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { BrandMark } from './BrandMark'

interface SidebarNavProps {
  onNavigate?: () => void
}

interface NavGroup {
  label: string
  items: {
    to: string
    label: string
    icon: typeof LayoutDashboard
  }[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Coordination',
    items: [
      { to: '/donations', label: 'Donations', icon: HeartHandshake },
      { to: '/shelters', label: 'Shelters', icon: Building2 },
      { to: '/allocation', label: 'Smart Allocation', icon: Sparkles },
    ],
  },
  {
    label: 'Field Logistics',
    items: [
      { to: '/volunteers', label: 'Volunteers', icon: Users },
      { to: '/deliveries', label: 'Deliveries', icon: Truck },
    ],
  },
  {
    label: 'Reporting',
    items: [
      { to: '/analytics', label: 'Impact Analytics', icon: BarChart3 },
    ],
  },
]

export function SidebarNav({ onNavigate }: SidebarNavProps) {
  return (
    <div className="flex h-full flex-col justify-between border-r border-border-warm bg-surface px-4 py-5">
      <div>
        <div className="px-2 pb-5">
          <NavLink
            to="/"
            onClick={onNavigate}
            aria-label="WarmthGrid AI Home"
            className="block rounded-xl focus-visible:outline-2 focus-visible:outline-forest-600"
          >
            <BrandMark compact />
          </NavLink>
        </div>

        <nav aria-label="Main navigation" className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
                {group.label}
              </p>
              <ul className="mt-1.5 space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-forest-600 ${
                            isActive
                              ? 'bg-forest-700 text-white shadow-xs'
                              : 'text-ink-muted hover:bg-forest-50 hover:text-forest-800'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-3 border-t border-border-warm pt-4">
        <div className="rounded-xl border border-border-warm bg-canvas p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-ink">
            <Lock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>Milestone 1 Scope</span>
          </div>
          <p className="mt-1 leading-relaxed text-ink-subtle">
            Frontend UI &amp; local demo state only. Auth, DB &amp; AWS sync
            unlock in Milestone 2+.
          </p>
        </div>

        <NavLink
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink-muted transition hover:bg-surface-muted hover:text-ink"
        >
          <Home className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Landing Page
        </NavLink>
      </div>
    </div>
  )
}
