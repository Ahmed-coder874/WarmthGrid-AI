import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { loadTsModule, REPO_ROOT, withMockDdb } from './helpers/testHarness.mjs'

const source = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

function listFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...listFiles(full))
    else out.push(full)
  }
  return out
}

test('role-based default routes and post-auth destination guards enforce RBAC and prevent open/loop redirects', async () => {
  const mod = await loadTsModule('src/lib/authRedirect.ts')
  try {
    const {
      getDefaultRouteForGroups,
      isRouteAllowedForGroups,
      resolvePostAuthDestination,
      isTokenExpired,
      isUserAlreadyAuthenticatedError,
      isSessionInvalidError,
    } = mod.exports

    assert.equal(getDefaultRouteForGroups(['Admins']), '/admin')
    assert.equal(getDefaultRouteForGroups(['Donors']), '/dashboard')
    assert.equal(getDefaultRouteForGroups(['Volunteers']), '/dashboard')
    assert.equal(getDefaultRouteForGroups(['ShelterCoordinators']), '/dashboard')
    assert.equal(getDefaultRouteForGroups([]), '/dashboard')

    // Route authorization matrix
    assert.equal(isRouteAllowedForGroups('/admin', ['Donors']), false)
    assert.equal(isRouteAllowedForGroups('/admin/users', ['Volunteers']), false)
    assert.equal(isRouteAllowedForGroups('/admin/support', ['ShelterCoordinators']), false)
    assert.equal(isRouteAllowedForGroups('/analytics', ['Donors']), false)
    assert.equal(isRouteAllowedForGroups('/allocation', ['ShelterCoordinators']), false)
    assert.equal(isRouteAllowedForGroups('/donations', ['Volunteers']), false)
    assert.equal(isRouteAllowedForGroups('/shelters', ['Donors']), false)
    assert.equal(isRouteAllowedForGroups('/inventory', ['Donors']), false)
    assert.equal(isRouteAllowedForGroups('/inventory', ['ShelterCoordinators']), true)
    assert.equal(isRouteAllowedForGroups('/deliveries', ['Volunteers']), true)
    assert.equal(isRouteAllowedForGroups('/deliveries', ['Donors']), false)
    assert.equal(isRouteAllowedForGroups('/admin/users', ['Admins']), true)
    assert.equal(isRouteAllowedForGroups('/allocation', ['Admins']), true)
    assert.equal(isRouteAllowedForGroups('/analytics', ['Admins']), true)
    assert.equal(isRouteAllowedForGroups('/profile', ['Donors']), true)
    assert.equal(isRouteAllowedForGroups('/notifications', ['Volunteers']), true)
    assert.equal(isRouteAllowedForGroups('/support', ['ShelterCoordinators']), true)

    // Post-auth redirect safety
    assert.equal(resolvePostAuthDestination(null, ['Admins']), '/admin')
    assert.equal(resolvePostAuthDestination('/admin/centres', ['Admins']), '/admin/centres')
    assert.equal(resolvePostAuthDestination('/admin/centres', ['Donors']), '/dashboard')
    assert.equal(resolvePostAuthDestination('//evil.example/phish', ['Admins']), '/admin')
    assert.equal(resolvePostAuthDestination('/login', ['Donors']), '/dashboard')
    assert.equal(resolvePostAuthDestination('/register', ['Admins']), '/admin')
    assert.equal(resolvePostAuthDestination('/confirm', ['Volunteers']), '/dashboard')
    assert.equal(resolvePostAuthDestination('/', ['Admins']), '/admin')
    assert.equal(resolvePostAuthDestination('/donations?tab=history', ['Donors']), '/donations?tab=history')
    assert.equal(resolvePostAuthDestination('/donations?tab=history', ['Volunteers']), '/dashboard')

    // Expired token and error classifiers
    const now = 1_700_000_000_000
    assert.equal(isTokenExpired(Math.floor(now / 1000) - 5, now), true)
    assert.equal(isTokenExpired(Math.floor(now / 1000) + 60, now), false)
    assert.equal(isTokenExpired(undefined, now), true)
    assert.equal(isTokenExpired(NaN, now), true)

    const alreadyErr = new Error('There is already a signed in user.')
    alreadyErr.name = 'UserAlreadyAuthenticatedException'
    assert.equal(isUserAlreadyAuthenticatedError(alreadyErr), true)
    assert.equal(isUserAlreadyAuthenticatedError(new Error('Wrong password')), false)

    const expiredErr = new Error('Refresh Token has expired')
    expiredErr.name = 'NotAuthorizedException'
    assert.equal(isSessionInvalidError(expiredErr), true)
  } finally {
    mod.cleanup()
  }
})

test('AuthPage hides login form during session check and while authenticated, and supports password reset and account switching', () => {
  const authPage = source('src/pages/AuthPage.tsx')
  assert.match(authPage, /if \(loading\) \{[\s\S]*Checking your session/)
  assert.match(authPage, /if \(user\) \{[\s\S]*Already signed in[\s\S]*Sign out & switch account/)
  assert.match(authPage, /resolvePostAuthDestination\(fromPathname, user\.groups\)/)
  assert.match(authPage, /resolvePostAuthDestination\(\s*fromPathname,\s*result\.user\.groups/)
  assert.match(authPage, /mode === 'forgot'/)
  assert.match(authPage, /mode === 'reset'/)
  assert.match(authPage, /Forgot password\?/)
})

test('AuthContext handles stale/expired sessions, UserAlreadyAuthenticatedException, cross-tab sync, and password reset', () => {
  const ctx = source('src/app/AuthContext.tsx')
  assert.match(ctx, /fetchAuthSession\(\{ forceRefresh: true \}\)/)
  assert.match(ctx, /isTokenExpired\(/)
  assert.match(ctx, /isUserAlreadyAuthenticatedError\(err\)/)
  assert.match(ctx, /Another account .* is already signed in/)
  assert.match(ctx, /A stale session was detected and cleared/)
  assert.match(ctx, /Hub\.listen\('auth'/)
  assert.match(ctx, /addEventListener\('storage'/)
  assert.match(ctx, /resetPassword\(/)
  assert.match(ctx, /confirmResetPassword\(/)
})

test('role navigation across DashboardPage, OperationalDashboardPanel, SheltersPage, and ProfileDropdown has no dead Admin-only links', () => {
  const dashboard = source('src/pages/DashboardPage.tsx')
  assert.match(dashboard, /\{isAdmin \? \(\s*<Link to="\/allocation">/)
  assert.doesNotMatch(dashboard, /isCoordinator \|\| isAdmin[\s\S]{0,120}\/allocation/)

  const panel = source('src/components/dashboard/OperationalDashboardPanel.tsx')
  assert.match(panel, /\{isAdmin \? \(\s*<Link to="\/allocation">/)

  const shelters = source('src/pages/SheltersPage.tsx')
  assert.match(shelters, /\{isAdmin \? \(\s*<Link to="\/allocation">/)

  const dropdown = source('src/components/layout/ProfileDropdown.tsx')
  assert.match(dropdown, /user\.groups\.includes\('Admins'\) \? '\/admin\/support' : '\/support'/)

  const landing = source('src/pages/LandingPage.tsx')
  assert.match(landing, /getDefaultRouteForGroups\(user\.groups\)/)
  assert.match(landing, /Switch Account/)
})

test('toUserFacingError converts missing GraphQL fields, unauthorized, and network errors cleanly', async () => {
  const mod = await loadTsModule('src/lib/apiErrors.ts')
  try {
    const { toUserFacingError } = mod.exports
    assert.match(
      toUserFacingError(
        new Error("FieldUndefined: Field 'status' in type 'Donation' is undefined"),
        'fallback',
      ),
      /latest AWS backend update/i,
    )
    assert.match(
      toUserFacingError(new Error('Failed to fetch'), 'fallback'),
      /Unable to reach the AWS backend service/i,
    )
    assert.match(
      toUserFacingError(new Error('Unauthorized: Admins only'), 'fallback'),
      /not authorized/i,
    )
    assert.match(
      toUserFacingError(new Error('[Lambda:Unhandled] TypeError: boom'), 'fallback'),
      /unexpected error/i,
    )
  } finally {
    mod.cleanup()
  }
})

test('donationOperations handles empty tables and enforces available/depleted quantity invariants', async () => {
  const mod = await loadTsModule('amplify/functions/donation-operations/handler.ts')
  try {
    const prevEnv = { ...process.env }
    process.env.DONATION_TABLE_NAME = 'DonationTable'
    process.env.COLLECTION_CENTRE_TABLE_NAME = 'CentreTable'
    process.env.ACTIVITY_LOG_TABLE_NAME = 'ActivityTable'
    process.env.USER_TABLE_NAME = 'UserTable'

    const adminIdentity = {
      sub: '11111111-1111-4111-8111-111111111111',
      claims: { sub: '11111111-1111-4111-8111-111111111111', 'cognito:groups': ['Admins'] },
    }

    try {
      await withMockDdb(
        (cmd) => {
          if (cmd.constructor.name === 'QueryCommand') return { Items: [] }
          if (cmd.constructor.name === 'GetCommand') {
            return {
              Item: {
                id: cmd.input.Key.id,
                quantityTotal: 10,
                quantityAvailable: cmd.input.Key.id === 'don-empty' ? 0 : 5,
                status: 'inspected',
              },
            }
          }
          return {}
        },
        async () => {
          const empty = await mod.exports.handler({
            fieldName: 'listOperationalDonations',
            arguments: { onlyAvailable: true, limit: 20 },
            identity: adminIdentity,
          })
          assert.deepEqual(empty.items, [])
          assert.equal(empty.nextToken, null)

          await assert.rejects(
            () =>
              mod.exports.handler({
                fieldName: 'adminUpdateDonationStatus',
                arguments: { donationId: 'don-empty', status: 'available' },
                identity: adminIdentity,
              }),
            /0 available units/i,
          )
          await assert.rejects(
            () =>
              mod.exports.handler({
                fieldName: 'adminUpdateDonationStatus',
                arguments: { donationId: 'don-partial', status: 'depleted' },
                identity: adminIdentity,
              }),
            /remaining available units/i,
          )
        },
      )
    } finally {
      process.env = prevEnv
    }
  } finally {
    mod.cleanup()
  }
})

test('frontend src/ contains no hardcoded AWS access keys, secret keys, or private key headers', () => {
  const srcFiles = listFiles(join(REPO_ROOT, 'src'))
  assert.ok(srcFiles.length > 0)
  for (const file of srcFiles) {
    if (!/\.(ts|tsx|js|jsx|css|html)$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    assert.ok(!/AKIA[0-9A-Z]{16}/.test(text), `Possible AWS access key in ${file}`)
    assert.ok(!/ASIA[0-9A-Z]{16}/.test(text), `Possible temporary AWS key in ${file}`)
    assert.ok(!/BEGIN (RSA|EC|OPENSSH|PRIVATE) KEY/.test(text), `Private key header in ${file}`)
    assert.ok(!/AWS_SECRET_ACCESS_KEY/.test(text), `AWS_SECRET_ACCESS_KEY reference in ${file}`)
  }
})
