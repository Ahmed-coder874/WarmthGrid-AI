import { createContext } from 'react'

export interface AuthUser {
  id: string
  email: string
  groups: string[]
  username?: string
  name?: string
  emailVerified?: boolean
  sessionIssuedAt?: number
  sessionExpiresAt?: number
}

export interface SignInResult {
  user: AuthUser
  alreadySignedIn: boolean
}

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  sessionNotice: string | null
  clearSessionNotice: () => void
  signInUser: (email: string, password: string) => Promise<SignInResult>
  signUpDonor: (name: string, email: string, password: string) => Promise<void>
  confirmRegistration: (email: string, code: string) => Promise<void>
  resendConfirmationCode: (email: string) => Promise<void>
  resetPasswordRequest: (email: string) => Promise<void>
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<void>
  signOutUser: () => Promise<void>
  refreshSession: () => Promise<AuthUser | null>
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined)
