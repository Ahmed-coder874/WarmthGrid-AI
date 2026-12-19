export type ApiError = {
  message?: unknown
  errorType?: unknown
  path?: unknown
  locations?: unknown
  extensions?: unknown
}

export function describeApiError(error: ApiError, index: number) {
  const message = typeof error?.message === 'string' && error.message.trim()
    ? error.message.trim()
    : 'Unknown GraphQL error'
  const type = typeof error?.errorType === 'string' ? ` [${error.errorType}]` : ''
  const path = Array.isArray(error?.path) && error.path.length
    ? ` at ${error.path.map(String).join('.')}`
    : ''
  return `AWS GraphQL error ${index + 1}${type}${path}: ${message}`
}

export function throwApiErrors(errors: readonly ApiError[] | null | undefined) {
  if (errors?.length) {
    throw new Error(errors.map(describeApiError).join('; '))
  }
}

/**
 * Converts low-level AWS/Lambda error strings into clear user-facing copy
 * without swallowing failures or exposing raw runtime stack details.
 */
export function toUserFacingError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message.trim() : ''
  if (!raw) return fallback

  const lower = raw.toLowerCase()
  if (
    lower.includes('lambda:unhandled') ||
    lower.includes('cannot read properties of undefined') ||
    lower.includes('typeerror:') ||
    lower.includes('referenceerror:')
  ) {
    console.error('[WarmthGrid AWS error]', raw)
    return 'The AWS backend service encountered an unexpected error. Please try again or contact an administrator.'
  }

  if (
    lower.includes('fieldundefined') ||
    lower.includes('cannot query field') ||
    lower.includes('no field named') ||
    (lower.includes("field '") && lower.includes("' is undefined")) ||
    lower.includes('is not a function')
  ) {
    console.error('[WarmthGrid schema mismatch]', raw)
    return 'This feature requires the latest AWS backend update to be deployed before it can be used live.'
  }

  if (lower.includes('not authorized') || lower.includes('unauthorized')) {
    return 'Your account is not authorized to perform this action or view these records.'
  }

  if (lower.includes('networkerror') || lower.includes('failed to fetch')) {
    return 'Unable to reach the AWS backend service. Check your connection and retry.'
  }

  return raw
}
