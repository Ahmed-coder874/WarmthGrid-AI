import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
} from 'aws-amplify/auth'
import { Hub } from 'aws-amplify/utils'

import {
  isSessionInvalidError,
  isTokenExpired,
  isUserAlreadyAuthenticatedError,
} from '../lib/authRedirect'
import { AuthContext, type AuthUser, type SignInResult } from './auth-context'

function extractAuthUser(
  currentUser: { userId: string; username: string },
  payload: Record<string, unknown>,
): AuthUser {
  const email = String(payload.email ?? '')
  const groupsValue = payload['cognito:groups']
  const emailVerifiedClaim = payload.email_verified
  const emailVerified =
    emailVerifiedClaim === true || emailVerifiedClaim === 'true'
  const groups = Array.isArray(groupsValue) ? groupsValue.map(String) : []
  const issuedAt = payload.iat
  const expiresAt = payload.exp

  return {
    id: currentUser.userId,
    email,
    groups,
    username: currentUser.username,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    emailVerified: emailVerifiedClaim === undefined ? undefined : emailVerified,
    sessionIssuedAt: typeof issuedAt === 'number' ? issuedAt : undefined,
    sessionExpiresAt: typeof expiresAt === 'number' ? expiresAt : undefined,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const sessionVersion = useRef(0)

  const clearStaleCognitoSession = useCallback(async (showExpiredNotice: boolean) => {
    try {
      await signOut()
    } catch {
      // Ignore remote sign-out failures while clearing broken local state.
    }
    setUser(null)
    if (showExpiredNotice) {
      setSessionNotice('Your previous session expired or is no longer valid. Please sign in again.')
    }
  }, [])

  const refreshSession = useCallback(async (): Promise<AuthUser | null> => {
    const version = ++sessionVersion.current
    let hadCurrentUser = false

    try {
      const currentUser = await getCurrentUser()
      hadCurrentUser = true
      let session = await fetchAuthSession()
      let payload = session.tokens?.idToken?.payload as
        | Record<string, unknown>
        | undefined

      const exp = typeof payload?.exp === 'number' ? payload.exp : undefined
      if (!payload || isTokenExpired(exp)) {
        session = await fetchAuthSession({ forceRefresh: true })
        payload = session.tokens?.idToken?.payload as
          | Record<string, unknown>
          | undefined
      }

      if (version !== sessionVersion.current) return null

      const refreshedExp =
        typeof payload?.exp === 'number' ? payload.exp : undefined
      if (!payload || isTokenExpired(refreshedExp)) {
        await clearStaleCognitoSession(true)
        return null
      }

      const hydrated = extractAuthUser(currentUser, payload)
      setUser(hydrated)
      setSessionNotice(null)
      return hydrated
    } catch (err) {
      if (version !== sessionVersion.current) return null
      if (hadCurrentUser || isSessionInvalidError(err)) {
        await clearStaleCognitoSession(hadCurrentUser)
      } else {
        setUser(null)
      }
      return null
    } finally {
      if (version === sessionVersion.current) setLoading(false)
    }
  }, [clearStaleCognitoSession])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return refreshSession()
    })

    const unsubscribeHub = Hub.listen('auth', ({ payload }) => {
      if (!active) return
      if (payload.event === 'signedOut') {
        sessionVersion.current += 1
        setUser(null)
        setLoading(false)
      } else if (payload.event === 'tokenRefresh_failure') {
        void clearStaleCognitoSession(true)
      } else if (payload.event === 'signedIn' || payload.event === 'tokenRefresh') {
        void refreshSession()
      }
    })

    const handleStorage = (event: StorageEvent) => {
      if (!event.key) {
        void refreshSession()
        return
      }
      if (event.key.startsWith('CognitoIdentityServiceProvider.')) {
        void refreshSession()
      }
    }
    window.addEventListener('storage', handleStorage)

    const cleanup = () => {
      active = false
      unsubscribeHub()
      window.removeEventListener('storage', handleStorage)
    }
    return cleanup
  }, [refreshSession, clearStaleCognitoSession])

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null)
  }, [])

  const signInUser = async (
    email: string,
    password: string,
  ): Promise<SignInResult> => {
    const normalizedEmail = email.trim().toLowerCase()
    setSessionNotice(null)

    try {
      const result = await signIn({
        username: normalizedEmail,
        password,
      })

      if (!result.isSignedIn) {
        throw new Error(
          `Additional sign-in step required: ${result.nextStep.signInStep}`,
        )
      }

      sessionStorage.removeItem('warmthgrid_registration_email')
      const hydrated = await refreshSession()
      if (!hydrated) {
        throw new Error(
          'Sign-in succeeded in Cognito, but the session tokens could not be loaded. Please try again.',
        )
      }
      return { user: hydrated, alreadySignedIn: false }
    } catch (err) {
      if (isUserAlreadyAuthenticatedError(err)) {
        const existing = await refreshSession()
        if (existing) {
          if (existing.email.toLowerCase() === normalizedEmail) {
            return { user: existing, alreadySignedIn: true }
          }
          throw new Error(
            `Another account (${existing.email || 'current user'}) is already signed in. Sign out first to switch accounts.`,
            { cause: err },
          )
        }
        // Stale local session could not be restored; clear it and ask user to retry cleanly.
        await clearStaleCognitoSession(false)
        throw new Error(
          'A stale session was detected and cleared. Please submit the form again to sign in.',
          { cause: err },
        )
      }
      throw err
    }
  }

  const signUpDonor = async (
    name: string,
    email: string,
    password: string,
  ) => {
    await signUp({
      username: email.trim().toLowerCase(),
      password,
      options: {
        userAttributes: {
          email: email.trim().toLowerCase(),
          name: name.trim(),
        },
      },
    })
  }

  const confirmRegistration = async (email: string, code: string) => {
    await confirmSignUp({
      username: email.trim().toLowerCase(),
      confirmationCode: code.trim(),
    })
  }

  const resendConfirmationCode = async (email: string) => {
    await resendSignUpCode({
      username: email.trim().toLowerCase(),
    })
  }

  const resetPasswordRequest = async (email: string) => {
    await resetPassword({
      username: email.trim().toLowerCase(),
    })
  }

  const confirmPasswordReset = async (
    email: string,
    code: string,
    newPassword: string,
  ) => {
    await confirmResetPassword({
      username: email.trim().toLowerCase(),
      confirmationCode: code.trim(),
      newPassword,
    })
  }

  const signOutUser = async () => {
    sessionVersion.current += 1
    try {
      await signOut()
    } finally {
      // Clear local authorization state even when the remote sign-out request fails.
      setUser(null)
      setSessionNotice(null)
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionNotice,
        clearSessionNotice,
        signInUser,
        signUpDonor,
        confirmRegistration,
        resendConfirmationCode,
        resetPasswordRequest,
        confirmPasswordReset,
        signOutUser,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
