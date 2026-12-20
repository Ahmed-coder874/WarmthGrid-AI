import { createContext } from 'react'
import type { PendingSignInChallenge } from '../lib/mfaAuth'

export interface AuthUser {
  id: string
  email: string
  groups: string[]
  username?: string
  name?: string
  emailVerified?: boolean
  phoneNumber?: string
  phoneNumberVerified?: boolean
  sessionIssuedAt?: number
  sessionExpiresAt?: number
}

export type SignInResult =
  | {
      status: 'SIGNED_IN'
      user: AuthUser
      alreadySignedIn: boolean
    }
  | {
      status: 'CHALLENGE_REQUIRED'
      challenge: PendingSignInChallenge
    }

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  sessionNotice: string | null
  pendingChallenge: PendingSignInChallenge | null
  canResendChallenge: boolean
  clearSessionNotice: () => void
  signInUser: (email: string, password: string) => Promise<SignInResult>
  confirmSignInChallenge: (challengeResponse: string) => Promise<SignInResult>
  resendSignInChallengeCode: () => Promise<PendingSignInChallenge>
  cancelSignInChallenge: () => void
  signUpDonor: (
    name: string,
    email: string,
    password: string,
    phoneNumber?: string,
  ) => Promise<void>
  confirmRegistration: (email: string, code: string) => Promise<void>
  resendConfirmationCode: (email: string) => Promise<void>
  resetPasswordRequest: (email: string) => Promise<void>
  confirmPasswordReset: (
    email: string,
    code: string,
    newPassword: string,
  ) => Promise<void>
  signOutUser: () => Promise<void>
  refreshSession: () => Promise<AuthUser | null>
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined)
