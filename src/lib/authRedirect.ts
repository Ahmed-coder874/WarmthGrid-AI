const AUTH_ROUTES = new Set(['/login', '/register', '/confirm'])

const ALL_AUTHENTICATED_GROUPS = [
  'Admins',
  'Donors',
  'ShelterCoordinators',
  'Volunteers',
] as const

export function getDefaultRouteForGroups(groups: readonly string[] = []): string {
  return groups.includes('Admins') ? '/admin' : '/dashboard'
}

export function isRouteAllowedForGroups(
  pathname: string,
  groups: readonly string[] = [],
): boolean {
  const path = pathname.split('?')[0].split('#')[0]
  if (path === '/admin' || path.startsWith('/admin/')) {
    return groups.includes('Admins')
  }
  if (path === '/analytics' || path === '/allocation' || path === '/allocations') {
    return groups.includes('Admins')
  }
  if (path === '/donations') {
    return groups.includes('Donors') || groups.includes('Admins')
  }
  if (path === '/shelters' || path === '/inventory') {
    return groups.includes('ShelterCoordinators') || groups.includes('Admins')
  }
  if (path === '/volunteers') {
    return groups.includes('Volunteers') || groups.includes('Admins')
  }
  if (path === '/deliveries') {
    return (
      groups.includes('Volunteers') ||
      groups.includes('ShelterCoordinators') ||
      groups.includes('Admins')
    )
  }
  if (path === '/request-access') {
    return groups.includes('Donors')
  }
  if (
    path === '/dashboard' ||
    path === '/profile' ||
    path === '/account' ||
    path === '/notifications' ||
    path === '/support' ||
    path === '/my-applications'
  ) {
    return groups.some((group) =>
      (ALL_AUTHENTICATED_GROUPS as readonly string[]).includes(group),
    )
  }
  return false
}

export function resolvePostAuthDestination(
  fromPathname: string | undefined | null,
  groups: readonly string[] = [],
): string {
  const fallback = getDefaultRouteForGroups(groups)
  if (typeof fromPathname !== 'string') return fallback
  const trimmed = fromPathname.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback
  const barePath = trimmed.split('?')[0].split('#')[0]
  if (barePath === '/' || AUTH_ROUTES.has(barePath)) return fallback
  if (!isRouteAllowedForGroups(barePath, groups)) return fallback
  return trimmed
}

export function isTokenExpired(
  expSeconds: number | undefined | null,
  nowMs: number = Date.now(),
): boolean {
  if (typeof expSeconds !== 'number' || !Number.isFinite(expSeconds)) {
    return true
  }
  return expSeconds * 1000 <= nowMs
}

export function isUserAlreadyAuthenticatedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return (
    error.name === 'UserAlreadyAuthenticatedException' ||
    /already a signed in user/i.test(error.message)
  )
}

export function isSessionInvalidError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  const name = error.name ?? ''
  const msg = error.message ?? ''
  return (
    name === 'NotAuthorizedException' ||
    name === 'UserUnAuthenticatedException' ||
    name === 'UserNotFoundException' ||
    /refresh token has expired|session.*expired|not authenticated|no current user/i.test(msg)
  )
}
