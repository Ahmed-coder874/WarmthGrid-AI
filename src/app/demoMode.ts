const DEMO_MODE_KEY = 'warmthgrid-local-demo-mode'

/** The local preview switch is available only on Vite's development server. */
export function isLocalDemoMode(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(DEMO_MODE_KEY) === 'enabled'
  } catch {
    return false
  }
}

export function setLocalDemoMode(enabled: boolean): void {
  if (!import.meta.env.DEV || typeof window === 'undefined') return
  try {
    if (enabled) window.localStorage.setItem(DEMO_MODE_KEY, 'enabled')
    else window.localStorage.removeItem(DEMO_MODE_KEY)
  } catch {
    // A blocked localStorage should not interrupt normal Cognito/live use.
    return
  }
  window.location.assign('/dashboard')
}
