import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import { loadTsModule } from './helpers/testHarness.mjs'

const source = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

let mfaMod
let redirectMod

before(async () => {
  mfaMod = await loadTsModule('src/lib/mfaAuth.ts')
  redirectMod = await loadTsModule('src/lib/authRedirect.ts')
})

after(() => {
  mfaMod?.cleanup()
  redirectMod?.cleanup()
})

test('1. email OTP challenge masks destination and validates 6-digit codes', () => {
  const { mapSignInStepToChallenge, isValidOtpCode, sanitizeOtpInput } =
    mfaMod.exports
  const challenge = mapSignInStepToChallenge(
    {
      signInStep: 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE',
      codeDeliveryDetails: {
        deliveryMedium: 'EMAIL',
        destination: 'donor.account@example.org',
      },
    },
    'donor.account@example.org',
  )
  assert.equal(challenge.step, 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE')
  assert.equal(challenge.deliveryMedium, 'EMAIL')
  assert.equal(challenge.maskedDestination, 'd***@example.org')
  assert.ok(!challenge.maskedDestination.includes('donor.account'))
  assert.equal(isValidOtpCode('123456'), true)
  assert.equal(isValidOtpCode('12345'), false)
  assert.equal(isValidOtpCode('12a456'), false)
  assert.equal(sanitizeOtpInput('12-34 5678'), '123456')
})

test('2. SMS OTP challenge masks phone number safely', () => {
  const { mapSignInStepToChallenge, maskPhoneNumber } = mfaMod.exports
  const challenge = mapSignInStepToChallenge({
    signInStep: 'CONFIRM_SIGN_IN_WITH_SMS_CODE',
    codeDeliveryDetails: {
      deliveryMedium: 'SMS',
      destination: '+919876543210',
    },
  })
  assert.equal(challenge.step, 'CONFIRM_SIGN_IN_WITH_SMS_CODE')
  assert.equal(challenge.deliveryMedium, 'SMS')
  assert.equal(challenge.maskedDestination, '+91 ******3210')
  assert.ok(!challenge.maskedDestination.includes('987654'))
  assert.equal(maskPhoneNumber('+********3210'), '+********3210')
})

test('3. invalid OTP error maps cleanly without leaking OTP or stack details', () => {
  const { classifyMfaError } = mfaMod.exports
  const err = Object.assign(new Error('Invalid verification code 998877 provided'), {
    name: 'CodeMismatchException',
  })
  const classified = classifyMfaError(err)
  assert.equal(classified.kind, 'invalid')
  assert.match(classified.message, /incorrect/i)
  assert.ok(!classified.message.includes('998877'))
})

test('4. expired OTP and expired challenge session map cleanly', () => {
  const { classifyMfaError } = mfaMod.exports
  const expiredCode = Object.assign(new Error('Code expired'), {
    name: 'ExpiredCodeException',
  })
  assert.equal(classifyMfaError(expiredCode).kind, 'expired')
  const expiredSession = Object.assign(new Error('Invalid session for the user'), {
    name: 'NotAuthorizedException',
  })
  assert.equal(classifyMfaError(expiredSession).kind, 'expired')
})

test('5. resend uses 60s cooldown and keeps credentials strictly in memory only', () => {
  const { MFA_RESEND_COOLDOWN_SECONDS } = mfaMod.exports
  assert.equal(MFA_RESEND_COOLDOWN_SECONDS, 60)

  const ctx = source('src/app/AuthContext.tsx')
  assert.match(ctx, /pendingCredentialsRef = useRef/)
  assert.doesNotMatch(ctx, /localStorage\.setItem\([^)]*password/i)
  assert.doesNotMatch(ctx, /sessionStorage\.setItem\([^)]*password/i)
  assert.doesNotMatch(ctx, /console\.log\(/)
  assert.match(ctx, /resendSignInChallengeCode[\s\S]*await signIn\(/)

  const panel = source('src/components/auth/MfaChallengePanel.tsx')
  assert.match(panel, /CONFIRM_SIGN_IN_WITH_EMAIL_CODE/)
  assert.match(panel, /CONFIRM_SIGN_IN_WITH_SMS_CODE/)
  assert.match(panel, /Resend code in \$\{cooldown\}s/)
  assert.doesNotMatch(panel, /localStorage|sessionStorage|console\.log/)
})

test('6. MFA method selection displays only Cognito-allowed unique methods', () => {
  const { mapSignInStepToChallenge } = mfaMod.exports
  const challenge = mapSignInStepToChallenge({
    signInStep: 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION',
    allowedMFATypes: ['EMAIL', 'SMS', 'EMAIL', 'UNKNOWN_FACTOR'],
  })
  assert.equal(challenge.step, 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION')
  assert.deepEqual(challenge.allowedMFATypes, ['EMAIL', 'SMS'])

  const emailOnly = mapSignInStepToChallenge({
    signInStep: 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION',
    allowedMFATypes: ['EMAIL'],
  })
  assert.deepEqual(emailOnly.allowedMFATypes, ['EMAIL'])
})

test('7. MFA setup-required challenges map selection, email setup, and TOTP fallback', () => {
  const { mapSignInStepToChallenge } = mfaMod.exports
  const setupSelect = mapSignInStepToChallenge({
    signInStep: 'CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION',
    allowedMFATypes: ['EMAIL', 'TOTP'],
  })
  assert.equal(setupSelect.step, 'CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION')
  assert.deepEqual(setupSelect.allowedMFATypes, ['EMAIL', 'TOTP'])

  const emailSetup = mapSignInStepToChallenge(
    { signInStep: 'CONTINUE_SIGN_IN_WITH_EMAIL_SETUP' },
    'setup@example.org',
  )
  assert.equal(emailSetup.step, 'CONTINUE_SIGN_IN_WITH_EMAIL_SETUP')
  assert.equal(emailSetup.maskedDestination, 's***@example.org')

  const totpSetup = mapSignInStepToChallenge(
    {
      signInStep: 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP',
      totpSetupDetails: {
        sharedSecret: 'JBSWY3DPEHPK3PXP',
        getSetupUri: (app, account) =>
          new URL(
            `otpauth://totp/${encodeURIComponent(app)}:${encodeURIComponent(account ?? '')}?secret=JBSWY3DPEHPK3PXP`,
          ),
      },
    },
    'admin@example.org',
  )
  assert.equal(totpSetup.step, 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP')
  assert.equal(totpSetup.totpSharedSecret, 'JBSWY3DPEHPK3PXP')
  assert.match(totpSetup.totpSetupUri, /^otpauth:\/\/totp\/WarmthGrid%20AI/)
})

test('8. existing user without verified phone cannot enable SMS OTP and profile save never overwrites phone', () => {
  const { readPoolMfaCapabilities } = mfaMod.exports
  assert.deepEqual(
    readPoolMfaCapabilities({ mfa_configuration: 'NONE', mfa_methods: ['SMS', 'EMAIL'] }),
    { mode: 'OFF', enabledMethods: [] },
  )
  assert.deepEqual(
    readPoolMfaCapabilities({ mfa_configuration: 'OPTIONAL', mfa_methods: ['EMAIL', 'SMS'] }),
    { mode: 'OPTIONAL', enabledMethods: ['EMAIL', 'SMS'] },
  )

  const account = source('src/pages/AccountPage.tsx')
  assert.match(
    account,
    /SMS verification and SMS OTP delivery are not enabled on the live AWS Cognito User Pool yet/,
  )
  assert.match(
    account,
    /SMS OTP cannot be enabled until a valid international phone number is added and verified/,
  )
  assert.match(account, /disabled=\{!poolMfa\.enabledMethods\.includes\('SMS'\) \|\| phoneBusy\}/)
  assert.match(account, /confirmReplacePhone/)
  assert.doesNotMatch(
    account.slice(account.indexOf('const handleSaveProfile'), account.indexOf('const handleRequestEmailChange')),
    /attrsToUpdate\.phone_number/,
  )
})

test('9. existing user without verified email cannot enable Email OTP preference', () => {
  const account = source('src/pages/AccountPage.tsx')
  assert.match(account, /if \(preferred === 'EMAIL' && !user\?\.emailVerified\)/)
  assert.match(account, /disabled=\{mfaBusy \|\| !user\.emailVerified\}/)
})

test('10. network, throttling, and Cognito delivery failures classify safely', () => {
  const { classifyMfaError } = mfaMod.exports
  assert.equal(
    classifyMfaError(Object.assign(new Error('SES identity not verified'), { name: 'MessageRejected' })).kind,
    'delivery',
  )
  assert.equal(
    classifyMfaError(Object.assign(new Error('Role policy missing'), { name: 'InvalidSmsRoleAccessPolicyException' })).kind,
    'delivery',
  )
  assert.equal(
    classifyMfaError(Object.assign(new Error('Attempt limit exceeded'), { name: 'LimitExceededException' })).kind,
    'throttled',
  )
  assert.equal(classifyMfaError(new Error('Failed to fetch')).kind, 'network')
})

test('11. AuthContext never sets user before confirmSignIn completes and tokens hydrate', () => {
  const ctx = source('src/app/AuthContext.tsx')
  const confirmBlock = ctx.slice(
    ctx.indexOf('const confirmSignInChallenge'),
    ctx.indexOf('const resendSignInChallengeCode'),
  )
  assert.match(confirmBlock, /await confirmSignIn\(/)
  assert.match(confirmBlock, /if \(!result\.isSignedIn\)[\s\S]*return \{ status: 'CHALLENGE_REQUIRED'/)
  assert.match(confirmBlock, /await finalizeSignedInSession\(\)/)
  assert.doesNotMatch(confirmBlock, /setUser\(/)
})

test('12. Admin role routes to /admin after authentication', () => {
  assert.equal(redirectMod.exports.resolvePostAuthDestination(null, ['Admins']), '/admin')
})

test('13. Donor role routes to /dashboard and cannot enter /admin', () => {
  assert.equal(redirectMod.exports.resolvePostAuthDestination(null, ['Donors']), '/dashboard')
  assert.equal(redirectMod.exports.resolvePostAuthDestination('/admin', ['Donors']), '/dashboard')
})

test('14. Volunteer role routes to /dashboard and cannot enter /admin or /donations', () => {
  assert.equal(redirectMod.exports.resolvePostAuthDestination(null, ['Volunteers']), '/dashboard')
  assert.equal(redirectMod.exports.resolvePostAuthDestination('/admin', ['Volunteers']), '/dashboard')
  assert.equal(redirectMod.exports.resolvePostAuthDestination('/donations', ['Volunteers']), '/dashboard')
})

test('15. Shelter Coordinator role routes to /dashboard and cannot enter /allocation or /admin', () => {
  assert.equal(redirectMod.exports.resolvePostAuthDestination(null, ['ShelterCoordinators']), '/dashboard')
  assert.equal(redirectMod.exports.resolvePostAuthDestination('/allocation', ['ShelterCoordinators']), '/dashboard')
  assert.equal(redirectMod.exports.resolvePostAuthDestination('/admin', ['ShelterCoordinators']), '/dashboard')
})

test('16. logout clears pending MFA credentials, challenge, and user state', () => {
  const ctx = source('src/app/AuthContext.tsx')
  const signOutBlock = ctx.slice(ctx.indexOf('const signOutUser'), ctx.indexOf('return ('))
  assert.match(signOutBlock, /clearPendingChallengeState\(\)/)
  assert.match(signOutBlock, /await signOut\(\)/)
  assert.match(signOutBlock, /setUser\(null\)/)
})

test('17. password recovery challenge maps cleanly and reset APIs remain intact', () => {
  const { mapSignInStepToChallenge } = mfaMod.exports
  assert.equal(
    mapSignInStepToChallenge({ signInStep: 'RESET_PASSWORD' }).step,
    'RESET_PASSWORD',
  )
  const ctx = source('src/app/AuthContext.tsx')
  assert.match(ctx, /await resetPassword\(/)
  assert.match(ctx, /await confirmResetPassword\(/)
})

test('18. registration confirmation challenge maps cleanly and optional E.164 phone validates safely', () => {
  const { mapSignInStepToChallenge, normalizeE164Phone } = mfaMod.exports
  assert.equal(
    mapSignInStepToChallenge({ signInStep: 'CONFIRM_SIGN_UP' }).step,
    'CONFIRM_SIGN_UP',
  )
  assert.deepEqual(normalizeE164Phone(''), { value: null, error: null })
  assert.deepEqual(normalizeE164Phone('+91 98765 43210'), {
    value: '+919876543210',
    error: null,
  })
  assert.equal(normalizeE164Phone('9876543210').value, null)
  assert.ok(normalizeE164Phone('9876543210').error)
  assert.equal(normalizeE164Phone('+0123456789').value, null)
})
