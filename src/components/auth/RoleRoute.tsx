import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../../app/useAuth'
import { Button } from '../ui/Button'
import { isLocalDemoMode } from '../../app/demoMode'

interface RoleRouteProps {
  allowedGroups: string[]
  pageName: string
  allowDemoPreview?: boolean
}

export function RoleRoute({ allowedGroups, pageName, allowDemoPreview = false }: RoleRouteProps) {
  const { user } = useAuth()
  if (allowDemoPreview && isLocalDemoMode()) return <Outlet />
  const hasAccess = user?.groups.some((group) => allowedGroups.includes(group))

  if (!hasAccess) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4 py-10">
        <section role="alert" className="w-full rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
          <h1 className="text-xl font-bold">Access denied</h1>
          <p className="mt-2 text-sm leading-relaxed">
            Your signed-in account does not have a Cognito group authorized to open {pageName}. If you believe you need access, contact a WarmthGrid administrator.
          </p>
          <Link to="/" className="mt-4 inline-flex">
            <Button variant="primary">Return to home</Button>
          </Link>
        </section>
      </main>
    )
  }

  return <Outlet />
}
