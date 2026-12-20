export type SupportedMfaType = 'EMAIL' | 'SMS' | 'TOTP'

export type MfaChallengeStep =
  | 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE'
  | 'CONFIRM_SIGN_IN_WITH_SMS_CODE'
  | 'CONFIRM_SIGN_IN_WITH_TOTP_CODE'
  | 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION'
  | 'CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION'
  | 'CONTINUE_SIGN_IN_WITH_EMAIL_SETUP'
  | 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP'
  | 'CONFIRM_SIGN_UP'
  | 'RESET_PASSWORD'

export interface CodeDeliveryInfo {
  destination?: string
  deliveryMedium?: 'EMAIL' | 'SMS' | 'PHONE' | 'UNKNOWN'
  attributeName?: string
}

export interface NextSignInStepLike {
  signInStep: string
  codeDeliveryDetails?: CodeDeliveryInfo
  allowedMFATypes?: readonly string[]
  totpSetupDetails?: {
    sharedSecret: string
    getSetupUri: (appName: string, accountName?: string) => URL
  }
}

export interface PendingSignInChallenge {
  step: MfaChallengeStep
  maskedDestination?: string
  deliveryMedium?: 'EMAIL' | 'SMS' | 'PHONE' | 'UNKNOWN'
  allowedMFATypes: SupportedMfaType[]
  totpSharedSecret?: string
  totpSetupUri?: string
}

export type MfaErrorKind =
  | 'invalid'
  | 'expired'
  | 'throttled'
  | 'delivery'
  | 'network'
  | 'setup'
  | 'unknown'

export const MFA_RESEND_COOLDOWN_SECONDS = 60

/**
 * Masks an email address so full addresses are never displayed during OTP challenges.
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return 'your verified email address'
  }
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex + 1)
  if (local.includes('***')) {
    return trimmed
  }
  const visible = local.length <= 1 ? local : local.slice(0, 1)
  return `${visible}***@${domain}`
}

/**
 * Masks an international phone number while preserving only a short country prefix and last 4 digits.
 */
export function maskPhoneNumber(phone: string): string {
  const compact = phone.trim().replace(/[\s()-]/g, '')
  if (!compact) return 'your verified phone number'
  if (compact.includes('*')) return compact
  if (compact.length <= 4) return '****'
  const last4 = compact.slice(-4)
  if (compact.startsWith('+') && compact.length >= 8) {
    const prefix = compact.slice(0, Math.min(3, compact.length - 4))
    return `${prefix} ******${last4}`
  }
  return `******${last4}`
}

/**
 * Returns a masked destination label safe to display on OTP screens.
 */
export function maskDeliveryDestination(
  destination: string | undefined,
  medium: 'EMAIL' | 'SMS' | 'PHONE' | 'UNKNOWN' | undefined,
  fallbackEmail?: string,
): string {
  const raw = destination?.trim()
  if (raw) {
    if (medium === 'EMAIL' || raw.includes('@')) {
      return maskEmail(raw)
    }
    return maskPhoneNumber(raw)
  }
  if (medium === 'EMAIL' && fallbackEmail) {
    return maskEmail(fallbackEmail)
  }
  if (medium === 'EMAIL') return 'your verified email address'
  if (medium === 'SMS' || medium === 'PHONE') return 'your verified phone number'
  return 'your configured verification method'
}

/**
 * Validates and normalizes an international phone number to E.164 format (e.g. +919876543210).
 */
export function normalizeE164Phone(input: string): {
  value: string | null
  error: string | null
} {
  const trimmed = input.trim()
  if (!trimmed) return { value: null, error: null }
  const compact = trimmed.replace(/[\s()-]/g, '')
  if (!/^\+[1-9]\d{7,14}$/.test(compact)) {
    return {
      value: null,
      error:
        'Enter a valid international phone number in E.164 format (for example, +919876543210).',
    }
  }
  return { value: compact, error: null }
}

export function isValidOtpCode(code: string): boolean {
  return /^\d{6}$/.test(code.trim())
}

export function sanitizeOtpInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6)
}

export function filterSupportedMfaTypes(
  rawTypes: readonly string[] | undefined,
): SupportedMfaType[] {
  if (!rawTypes || rawTypes.length === 0) return []
  const seen = new Set<SupportedMfaType>()
  const result: SupportedMfaType[] = []
  for (const item of rawTypes) {
    const upper = item.toUpperCase()
    if (upper === 'EMAIL' || upper === 'SMS' || upper === 'TOTP') {
      if (!seen.has(upper)) {
        seen.add(upper)
        result.push(upper)
      }
    }
  }
  return result
}

/**
 * Converts Amplify Auth's signIn/confirmSignIn nextStep object into a UI-safe MFA challenge.
 * Throws if an unsupported challenge is encountered so sign-in can never silently bypass MFA.
 */
export function mapSignInStepToChallenge(
  nextStep: NextSignInStepLike,
  fallbackEmail?: string,
  appName = 'WarmthGrid AI',
): PendingSignInChallenge {
  const step = nextStep.signInStep
  const allowedMFATypes = filterSupportedMfaTypes(nextStep.allowedMFATypes)

  switch (step) {
    case 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE':
      return {
        step,
        deliveryMedium: nextStep.codeDeliveryDetails?.deliveryMedium ?? 'EMAIL',
        maskedDestination: maskDeliveryDestination(
          nextStep.codeDeliveryDetails?.destination,
          'EMAIL',
          fallbackEmail,
        ),
        allowedMFATypes,
      }
    case 'CONFIRM_SIGN_IN_WITH_SMS_CODE':
      return {
        step,
        deliveryMedium: nextStep.codeDeliveryDetails?.deliveryMedium ?? 'SMS',
        maskedDestination: maskDeliveryDestination(
          nextStep.codeDeliveryDetails?.destination,
          'SMS',
        ),
        allowedMFATypes,
      }
    case 'CONFIRM_SIGN_IN_WITH_TOTP_CODE':
      return {
        step,
        deliveryMedium: 'UNKNOWN',
        maskedDestination: 'your authenticator app',
        allowedMFATypes,
      }
    case 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION':
    case 'CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION':
      return {
        step,
        allowedMFATypes,
      }
    case 'CONTINUE_SIGN_IN_WITH_EMAIL_SETUP':
      return {
        step,
        deliveryMedium: 'EMAIL',
        maskedDestination: fallbackEmail ? maskEmail(fallbackEmail) : undefined,
        allowedMFATypes,
      }
    case 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP': {
      let totpSetupUri: string | undefined
      if (nextStep.totpSetupDetails?.getSetupUri) {
        try {
          totpSetupUri = nextStep.totpSetupDetails
            .getSetupUri(appName, fallbackEmail || undefined)
            .toString()
        } catch {
          totpSetupUri = undefined
        }
      }
      return {
        step,
        totpSharedSecret: nextStep.totpSetupDetails?.sharedSecret,
        totpSetupUri,
        allowedMFATypes,
      }
    }
    case 'CONFIRM_SIGN_UP':
    case 'RESET_PASSWORD':
      return {
        step,
        allowedMFATypes: [],
      }
    default:
      throw new Error(
        `Additional sign-in verification (${step}) is required but not yet supported in this interface.`,
      )
  }
}

/**
 * Classifies Cognito MFA and attribute-verification errors into safe user-facing messages.
 * Never returns raw tokens, codes, or internal stack traces.
 */
export function classifyMfaError(error: unknown): {
  kind: MfaErrorKind
  message: string
} {
  const errObj =
    typeof error === 'object' && error !== null
      ? (error as { name?: string; message?: string })
      : undefined
  const name = (errObj?.name ?? '').toLowerCase()
  const msg = (errObj?.message ?? (typeof error === 'string' ? error : '')).toLowerCase()

  if (name.includes('expiredcode') || msg.includes('expired')) {
    return {
      kind: 'expired',
      message:
        'This verification code has expired. Request a new code or return to sign in.',
    }
  }
  if (
    name.includes('codemismatch') ||
    name.includes('enablesoftwaretokenmfa') ||
    msg.includes('invalid verification code') ||
    msg.includes('mismatch') ||
    msg.includes('invalid code')
  ) {
    return {
      kind: 'invalid',
      message:
        'That verification code is incorrect. Check the latest 6-digit code and try again.',
    }
  }
  if (
    name.includes('limitexceeded') ||
    name.includes('toomanyrequests') ||
    name.includes('toomanyfailedattempts') ||
    msg.includes('attempt limit') ||
    msg.includes('too many')
  ) {
    return {
      kind: 'throttled',
      message:
        'Too many attempts or code requests. Please wait a few minutes before trying again.',
    }
  }
  if (
    name.includes('codedeliveryfailure') ||
    name.includes('invalidemailroleaccesspolicy') ||
    name.includes('invalidsmsroleaccesspolicy') ||
    name.includes('invalidsmsroletrustrelationship') ||
    name.includes('messagerejected') ||
    msg.includes('code delivery') ||
    msg.includes('sms') && msg.includes('sandbox') ||
    msg.includes('ses') && msg.includes('verified')
  ) {
    return {
      kind: 'delivery',
      message:
        'The verification code could not be delivered. Check that your delivery channel is verified and properly configured.',
    }
  }
  if (
    name.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network error') ||
    msg.includes('offline')
  ) {
    return {
      kind: 'network',
      message:
        'A network error interrupted verification. Check your connection and try again.',
    }
  }
  if (
    name.includes('notauthorized') &&
    (msg.includes('session') || msg.includes('token') || msg.includes('challenge'))
  ) {
    return {
      kind: 'expired',
      message:
        'Your verification session expired. Please return to sign in and start again.',
    }
  }
  if (
    name.includes('invalidparameter') &&
    (msg.includes('phone') || msg.includes('mfa') || msg.includes('email'))
  ) {
    return {
      kind: 'setup',
      message:
        'This MFA method is not ready for your account yet. Ensure the required email address or phone number is verified.',
    }
  }
  return {
    kind: 'unknown',
    message:
      'Verification could not be completed right now. Please check your code or return to sign in.',
  }
}

export interface PoolMfaCapabilities {
  mode: 'OFF' | 'OPTIONAL' | 'REQUIRED'
  enabledMethods: SupportedMfaType[]
}

/**
 * Reads Cognito MFA configuration exposed by amplify_outputs.json without assuming
 * unconfigured methods are available.
 */
export function readPoolMfaCapabilities(authConfig: {
  mfa_configuration?: string
  mfa_methods?: readonly string[]
} | null | undefined): PoolMfaCapabilities {
  const rawMode = (authConfig?.mfa_configuration ?? 'NONE').toUpperCase()
  const mode: PoolMfaCapabilities['mode'] =
    rawMode === 'OPTIONAL'
      ? 'OPTIONAL'
      : rawMode === 'ON' || rawMode === 'REQUIRED'
        ? 'REQUIRED'
        : 'OFF'

  const enabledMethods =
    mode === 'OFF' ? [] : filterSupportedMfaTypes(authConfig?.mfa_methods)

  return { mode, enabledMethods }
}
