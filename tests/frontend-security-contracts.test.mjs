import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadTsModule } from './helpers/testHarness.mjs'

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('primary routes retain role guards and Admin routes require AdminRoute', () => {
  const router = source('src/app/router.tsx')
  for (const path of ['/dashboard', '/donations', '/shelters', '/allocation', '/volunteers', '/deliveries', '/analytics']) {
    const routeStart = router.indexOf(`path: '${path}'`)
    assert.notEqual(routeStart, -1, `Missing route ${path}`)
    const nearbyGuard = router.slice(Math.max(0, routeStart - 400), routeStart)
    assert.match(nearbyGuard, /RoleRoute/, `${path} must remain behind a role guard`)
  }
  assert.match(router, /path: '\/allocations'.*Navigate to="\/allocation"/s)
  assert.match(router, /element: <AdminRoute \/>/)
  assert.match(router, /path: '\/admin'/)
  assert.match(router, /path: '\/admin\/centres'/)
})

test('demo role bypass is explicit per route and limited to Vite development mode', () => {
  const roleRoute = source('src/components/auth/RoleRoute.tsx')
  const demo = source('src/app/demoMode.ts')
  assert.match(roleRoute, /allowDemoPreview = false/)
  assert.match(roleRoute, /allowDemoPreview && isLocalDemoMode\(\)/)
  assert.match(demo, /!import\.meta\.env\.DEV/)
  assert.match(demo, /localStorage\.getItem\(DEMO_MODE_KEY\) === 'enabled'/)
})

test('sign-out clears local auth state even if Cognito sign-out errors', () => {
  const auth = source('src/app/AuthContext.tsx')
  const signOutBlock = auth.slice(auth.indexOf('const signOutUser'), auth.indexOf('return ('))
  assert.match(signOutBlock, /await signOut\(\)/)
  assert.match(signOutBlock, /finally\s*\{[\s\S]*setUser\(null\)/)
  assert.match(signOutBlock, /sessionVersion\.current \+= 1/)
})

test('demo donation submission uses only local context operation before the live API branch', () => {
  const donations = source('src/pages/DonationsPage.tsx')
  const demoBranch = donations.slice(donations.indexOf('if (demoMode)'), donations.indexOf('const result = await registerOperationalDonation'))
  assert.match(demoBranch, /addDonation\(/)
  assert.match(demoBranch, /Nothing was sent to AWS/)
  assert.doesNotMatch(demoBranch, /registerOperationalDonation\(/)
})

test('Admin collection-centre UI uses supported create/update operations and backend grants those only to Admins', () => {
  const page = source('src/pages/AdminCentresPage.tsx')
  const schema = source('amplify/data/resource.ts')
  assert.match(page, /client\.models\.CollectionCentre\.create/)
  assert.match(page, /client\.models\.CollectionCentre\.update/)
  assert.match(page, /if \(!isAdmin\)/)
  assert.match(schema, /allow\.group\('Admins'\)\.to\(\['create', 'read', 'update', 'delete'\]\)/)
  assert.match(schema, /CentreStatus: a\.enum\(\['open', 'near_capacity'\]\)/)
})

test('GraphQL error formatting preserves Amplify error type/path and handles missing messages', async () => {
  const apiErrors = await loadTsModule('src/lib/apiErrors.ts')
  try {
    assert.throws(
      () => apiErrors.exports.throwApiErrors([
        { message: 'Not authorized', errorType: 'Unauthorized', path: ['listOperationalDonations', 'items'] },
        {},
      ]),
      /AWS GraphQL error 1 \[Unauthorized\] at listOperationalDonations\.items: Not authorized; AWS GraphQL error 2: Unknown GraphQL error/,
    )
    assert.doesNotThrow(() => apiErrors.exports.throwApiErrors(null))
  } finally {
    apiErrors.cleanup()
  }
})
