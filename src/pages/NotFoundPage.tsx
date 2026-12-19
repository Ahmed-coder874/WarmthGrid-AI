import { ArrowLeft, Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../app/useAuth'
import { getDefaultRouteForGroups } from '../lib/authRedirect'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'

export function NotFoundPage() {
  const { user } = useAuth()
  const destination = user ? getDefaultRouteForGroups(user.groups) : '/login'
  const label = user
    ? destination === '/admin'
      ? 'Admin Dashboard'
      : 'Operations Dashboard'
    : 'Sign In'

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <Card className="max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-ink">Page not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          That WarmthGrid AI route does not exist. Return to the landing page or{' '}
          {user ? 'your dashboard.' : 'sign in.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/">
            <Button variant="outline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Landing Page
            </Button>
          </Link>
          <Link to={destination}>
            <Button variant="primary">{label}</Button>
          </Link>
        </div>
      </Card>
    </div>
  )
}
