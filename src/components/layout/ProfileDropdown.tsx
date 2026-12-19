import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  ChevronDown,
  LogOut,
  MessageSquare,
  UserCircle,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'

const ROLE_LABELS: Record<string, string> = {
  Admins: 'Administrator',
  Donors: 'Donor',
  ShelterCoordinators: 'Shelter Coordinator',
  Volunteers: 'Volunteer',
}

function getInitials(name?: string, email?: string): string {
  const source = (name || email || 'WG').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function getPrimaryRoleLabel(groups: string[]): string {
  if (groups.includes('Admins')) return ROLE_LABELS.Admins
  if (groups.includes('ShelterCoordinators')) return ROLE_LABELS.ShelterCoordinators
  if (groups.includes('Volunteers')) return ROLE_LABELS.Volunteers
  if (groups.includes('Donors')) return ROLE_LABELS.Donors
  return 'Member'
}

export function ProfileDropdown() {
  const { user, signOutUser } = useAuth()
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    if (!open) return
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  if (!user) return null

  const initials = getInitials(user.name, user.email)
  const primaryRole = getPrimaryRoleLabel(user.groups)

  const handleSignOut = async () => {
    setSigningOut(true)
    setOpen(false)
    try {
      await signOutUser()
    } catch {
      // AuthProvider clears local session state even if remote sign-out fails.
    } finally {
      navigate('/login', { replace: true })
      setSigningOut(false)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Open profile menu"
        className="inline-flex items-center gap-2 rounded-xl border border-border-warm bg-surface px-2 py-1.5 text-left transition hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-forest-600"
      >
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-forest-700 text-xs font-semibold text-white"
        >
          {initials}
        </span>
        <span className="hidden min-w-0 sm:block">
          <span className="block max-w-32 truncate text-xs font-semibold text-ink">
            {user.name || user.email || 'Account'}
          </span>
          <span className="block text-[10px] leading-tight text-ink-subtle">
            {primaryRole}
          </span>
        </span>
        <ChevronDown
          className="hidden h-3.5 w-3.5 text-ink-subtle sm:block"
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-border-warm bg-surface shadow-xl"
        >
          <div className="border-b border-border-warm px-4 py-3">
            <p className="truncate text-sm font-semibold text-ink">
              {user.name || 'WarmthGrid User'}
            </p>
            <p className="truncate text-xs text-ink-subtle">{user.email}</p>
            <span className="mt-1.5 inline-flex rounded-full border border-forest-200 bg-forest-50 px-2 py-0.5 text-[10px] font-semibold text-forest-700">
              {primaryRole}
            </span>
          </div>

          <div className="py-1.5">
            <Link
              to="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink-muted hover:bg-forest-50 hover:text-forest-800"
            >
              <UserCircle className="h-4 w-4" aria-hidden="true" />
              My Profile
            </Link>
            <Link
              to="/notifications"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink-muted hover:bg-forest-50 hover:text-forest-800"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              Notifications
            </Link>
            <Link
              to={user.groups.includes('Admins') ? '/admin/support' : '/support'}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink-muted hover:bg-forest-50 hover:text-forest-800"
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              {user.groups.includes('Admins') ? 'Support Management' : 'Support & Messages'}
            </Link>
          </div>

          <div className="border-t border-border-warm py-1.5">
            <button
              type="button"
              role="menuitem"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
