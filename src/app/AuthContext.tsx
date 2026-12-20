import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import {
  confirmResetPassword,
  confirmSignIn,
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
import {
  mapSignInStepToChallenge,
  normalizeE164Phone,
  type PendingSignInChallenge,
} from '../lib/mfaAuth'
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
  const phoneVerifiedClaim = payload.phone_number_verified
  const phoneNumberVerified =
    phoneVerifiedClaim === true || phoneVerifiedClaim === 'true'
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
    phoneNumber:
      typeof payload.phone_number === 'string' ? payload.phone_number : undefined,
    phoneNumberVerified:
      phoneVerifiedClaim === undefined ? undefined : phoneNumberVerified,
    sessionIssuedAt: typeof issuedAt === 'number' ? issuedAt : undefined,
    sessionExpiresAt: typeof expiresAt === 'number' ? expiresAt : undefined,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const [pendingChallenge, setPendingChallenge] =
    useState<PendingSignInChallenge | null>(null)
  const [canResendChallenge, setCanResendChallenge] = useState(false)
  const sessionVersion = useRef(0)

  // Held strictly in memory only during an active MFA challenge so standard Cognito
  // resend (re-initiating signIn) works without ever writing credentials to storage.
  const pendingCredentialsRef = useRef<{
    username: string
    password: string
  } | null>(null)

  const clearPendingChallengeState = useCallback(() => {
    pendingCredentialsRef.current = null
    setPendingChallenge(null)
    setCanResendChallenge(false)
  }, [])

  const clearStaleCognitoSession = useCallback(async (showExpiredNotice: boolean) => {
    try {
      await signOut()
    } catch {
      // Ignore remote sign-out failures while clearing broken local state.
    }
    clearPendingChallengeState()
    setUser(null)
    if (showExpiredNotice) {
      setSessionNotice('Your previous session expired or is no longer valid. Please sign in again.')
    }
  }, [clearPendingChallengeState])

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
        clearPendingChallengeState()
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
      pendingCredentialsRef.current = null
      unsubscribeHub()
      window.removeEventListener('storage', handleStorage)
    }
    return cleanup
  }, [refreshSession, clearStaleCognitoSession, clearPendingChallengeState])

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null)
  }, [])

  const finalizeSignedInSession = useCallback(async (): Promise<AuthUser> => {
    clearPendingChallengeState()
    sessionStorage.removeItem('warmthgrid_registration_email')
    const hydrated = await refreshSession()
    if (!hydrated) {
      throw new Error(
        'Sign-in succeeded in Cognito, but the session tokens could not be loaded. Please try again.',
      )
    }
    return hydrated
  }, [clearPendingChallengeState, refreshSession])

  const signInUser = async (
    email: string,
    password: string,
  ): Promise<SignInResult> => {
    const normalizedEmail = email.trim().toLowerCase()
    setSessionNotice(null)
    clearPendingChallengeState()

    try {
      const result = await signIn({
        username: normalizedEmail,
        password,
      })

      if (!result.isSignedIn) {
        const challenge = mapSignInStepToChallenge(
          result.nextStep,
          normalizedEmail,
        )
        if (
          challenge.step === 'CONFIRM_SIGN_UP' ||
          challenge.step === 'RESET_PASSWORD'
        ) {
          clearPendingChallengeState()
          return { status: 'CHALLENGE_REQUIRED', challenge }
        }
        pendingCredentialsRef.current = { username: normalizedEmail, password }
        setPendingChallenge(challenge)
        setCanResendChallenge(true)
        return { status: 'CHALLENGE_REQUIRED', challenge }
      }

      const hydrated = await finalizeSignedInSession()
      return { status: 'SIGNED_IN', user: hydrated, alreadySignedIn: false }
    } catch (err) {
      if (isUserAlreadyAuthenticatedError(err)) {
        const existing = await refreshSession()
        if (existing) {
          if (existing.email.toLowerCase() === normalizedEmail) {
            return { status: 'SIGNED_IN', user: existing, alreadySignedIn: true }
          }
          throw new Error(
            `Another account (${existing.email || 'current user'}) is already signed in. Sign out first to switch accounts.`,
            { cause: err },
          )
        }
        await clearStaleCognitoSession(false)
        throw new Error(
          'A stale session was detected and cleared. Please submit the form again to sign in.',
          { cause: err },
        )
      }
      throw err
    }
  }

  const confirmSignInChallenge = async (
    challengeResponse: string,
  ): Promise<SignInResult> => {
    const fallbackEmail = pendingCredentialsRef.current?.username
    const result = await confirmSignIn({
      challengeResponse: challengeResponse.trim(),
    })

    if (!result.isSignedIn) {
      const challenge = mapSignInStepToChallenge(result.nextStep, fallbackEmail)
      setPendingChallenge(challenge)
      setCanResendChallenge(pendingCredentialsRef.current !== null)
      return { status: 'CHALLENGE_REQUIRED', challenge }
    }

    const hydrated = await finalizeSignedInSession()
    return { status: 'SIGNED_IN', user: hydrated, alreadySignedIn: false }
  }

  const resendSignInChallengeCode = async (): Promise<PendingSignInChallenge> => {
    const creds = pendingCredentialsRef.current
    if (!creds) {
      clearPendingChallengeState()
      throw new Error(
        'Your sign-in session is no longer available for resend. Please return to sign in.',
      )
    }

    const result = await signIn({
      username: creds.username,
      password: creds.password,
    })

    if (result.isSignedIn) {
      await finalizeSignedInSession()
      throw new Error(
        'Authentication completed automatically. Refreshing your session.',
      )
    }

    const challenge = mapSignInStepToChallenge(result.nextStep, creds.username)
    setPendingChallenge(challenge)
    setCanResendChallenge(true)
    return challenge
  }

  const cancelSignInChallenge = useCallback(() => {
    clearPendingChallengeState()
  }, [clearPendingChallengeState])

  const signUpDonor = async (
    name: string,
    email: string,
    password: string,
    phoneNumber?: string,
  ) => {
    const normalizedEmail = email.trim().toLowerCase()
    const userAttributes: Record<string, string> = {
      email: normalizedEmail,
      name: name.trim(),
    }
    if (phoneNumber && phoneNumber.trim()) {
      const phoneCheck = normalizeE164Phone(phoneNumber)
      if (phoneCheck.error) {
        throw new Error(phoneCheck.error)
      }
      if (phoneCheck.value) {
        userAttributes.phone_number = phoneCheck.value
      }
    }

    await signUp({
      username: normalizedEmail,
      password,
      options: {
        userAttributes,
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
    clearPendingChallengeState()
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
        pendingChallenge,
        canResendChallenge,
        clearSessionNotice,
        signInUser,
        confirmSignInChallenge,
        resendSignInChallengeCode,
        cancelSignInChallenge,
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
