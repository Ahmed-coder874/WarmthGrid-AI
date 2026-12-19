export interface AppSyncIdentity {
  sub?: string
  username?: string
  claims?: Record<string, unknown>
}

export interface AppSyncResolverEvent {
  info?: { fieldName?: string }
  fieldName?: string
}

/**
 * Resolves the AppSync field name from either `event.info.fieldName` or
 * Amplify Gen 2's top-level `event.fieldName` Lambda invocation payload.
 */
export function resolveAppSyncFieldName(
  event?: AppSyncResolverEvent | null,
): string | undefined {
  const raw = event?.info?.fieldName ?? event?.fieldName
  if (typeof raw !== 'string') {
    return undefined
  }
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function getCallerGroups(identity?: AppSyncIdentity): string[] {
  const raw = identity?.claims?.['cognito:groups']
  return Array.isArray(raw) ? raw.map(String) : []
}

export function requireCallerSub(identity?: AppSyncIdentity): string {
  const sub = identity?.sub?.trim()
  if (!sub || sub.includes('::') || sub.includes('@')) {
    throw new Error(
      'Unauthorized: Authenticated caller Cognito sub is required.',
    )
  }
  return sub
}

/**
 * Validates stored or supplied bare Cognito sub values, rejecting composite or email strings.
 */
export function normalizeStoredSub(value?: string | null): string | undefined {
  const trimmed = value?.trim()
  if (!trimmed) {
    return undefined
  }
  if (trimmed.includes('::') || trimmed.includes('@')) {
    throw new Error(
      'Invalid user identity format: expected bare Cognito sub.',
    )
  }
  return trimmed
}

export function getRequiredEnv(name: string): string {
  const val = process.env[name]
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return val
}
