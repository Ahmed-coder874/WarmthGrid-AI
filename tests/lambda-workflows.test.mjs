import assert from 'node:assert/strict'
import test, { after, before } from 'node:test'
import { createRequire } from 'node:module'
import path from 'node:path'
import { loadTsModule, REPO_ROOT, withMockDdb } from './helpers/testHarness.mjs'

const require = createRequire(path.join(REPO_ROOT, 'package.json'))
const {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb')
const {
  CognitoIdentityProviderClient,
} = require('@aws-sdk/client-cognito-identity-provider')
const { SSMClient } = require('@aws-sdk/client-ssm')

let allocMod
let dispatchMod
let shelterMod
let donationMod
let feedMod
let auditMod
let postMod
let identityMod

before(async () => {
  process.env.USER_TABLE_NAME = 'UserTable'
  process.env.COLLECTION_CENTRE_TABLE_NAME = 'CollectionCentreTable'
  process.env.DONATION_TABLE_NAME = 'DonationTable'
  process.env.SHELTER_TABLE_NAME = 'ShelterTable'
  process.env.SHELTER_REQUEST_TABLE_NAME = 'ShelterRequestTable'
  process.env.VOLUNTEER_TABLE_NAME = 'VolunteerTable'
  process.env.ALLOCATION_TABLE_NAME = 'AllocationTable'
  process.env.DELIVERY_TABLE_NAME = 'DeliveryTable'
  process.env.ACTIVITY_LOG_TABLE_NAME = 'ActivityLogTable'
  process.env.AMPLIFY_AUTH_USERPOOL_ID = 'ap-south-1_TestPool123'

  ;[allocMod, dispatchMod, shelterMod, donationMod, feedMod, auditMod, postMod, identityMod] =
    await Promise.all([
      loadTsModule('amplify/functions/allocation-engine/handler.ts'),
      loadTsModule('amplify/functions/dispatch-delivery/handler.ts'),
      loadTsModule('amplify/functions/shelter-operations/handler.ts'),
      loadTsModule('amplify/functions/donation-operations/handler.ts'),
      loadTsModule('amplify/functions/activity-feed/handler.ts'),
      loadTsModule('amplify/functions/shared/auditLog.ts'),
      loadTsModule('amplify/functions/post-confirmation/handler.ts'),
      loadTsModule('amplify/functions/shared/identity.ts'),
    ])
})

after(() => {
  allocMod?.cleanup()
  dispatchMod?.cleanup()
  shelterMod?.cleanup()
  donationMod?.cleanup()
  feedMod?.cleanup()
  auditMod?.cleanup()
  postMod?.cleanup()
  identityMod?.cleanup()
})

function txCancelledError(msg = 'ConditionalCheckFailed') {
  const err = new Error(msg)
  err.name = 'TransactionCanceledException'
  return err
}

function conditionalCheckError(msg = 'The conditional request failed') {
  const err = new Error(msg)
  err.name = 'ConditionalCheckFailedException'
  return err
}

async function withMockAwsClients({ cognitoSend, ssmSend }, fn) {
  const origCognito = CognitoIdentityProviderClient.prototype.send
  const origSsm = SSMClient.prototype.send
  if (cognitoSend) {
    CognitoIdentityProviderClient.prototype.send = async function mockedCognito(cmd) {
      return cognitoSend(cmd)
    }
  }
  if (ssmSend) {
    SSMClient.prototype.send = async function mockedSsm(cmd) {
      return ssmSend(cmd)
    }
  }
  try {
    return await fn()
  } finally {
    CognitoIdentityProviderClient.prototype.send = origCognito
    SSMClient.prototype.send = origSsm
  }
}

// ============================================================================
// Identity & M4 Audit Integrity
// ============================================================================

test('identity validation rejects missing, composite (sub::username), and email identities across handlers', async () => {
  const badIdentities = [
    undefined,
    { claims: { 'cognito:groups': ['Admins'] } },
    { sub: 'sub-1::username', claims: { 'cognito:groups': ['Admins'] } },
    { sub: 'admin@example.com', claims: { 'cognito:groups': ['Admins'] } },
    { sub: '   ', claims: { 'cognito:groups': ['Donors'] } },
  ]

  for (const identity of badIdentities) {
    await assert.rejects(
      () =>
        shelterMod.exports.handler({
          info: { fieldName: 'reassignShelterCoordinator' },
          arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-2' },
          identity,
        }),
      /Unauthorized/,
    )
    await assert.rejects(
      () =>
        donationMod.exports.handler({
          info: { fieldName: 'registerDonation' },
          arguments: {
            donorName: 'Donor',
            donorType: 'Individual',
            category: 'Winter Coats',
            itemLabel: 'Coats',
            quantityTotal: 5,
            condition: 'New',
            sizeSummary: 'M/L',
            centreId: 'ctr-1',
          },
          identity,
        }),
      /Unauthorized/,
    )
  }

  assert.throws(
    () =>
      auditMod.exports.buildActivityLogItem({
        type: 'allocation',
        title: 'Test',
        detail: 'Missing actor',
        actorUserId: '',
        nowIso: '2026-12-18T00:00:00.000Z',
      }),
    /Audit integrity error/,
  )
  assert.throws(
    () =>
      auditMod.exports.buildActivityLogItem({
        type: 'allocation',
        title: 'Test',
        detail: 'Composite actor',
        actorUserId: 'sub-1::user',
        nowIso: '2026-12-18T00:00:00.000Z',
      }),
    /expected bare Cognito sub/,
  )
})

// ============================================================================
// Phase 1 — H2: Coordinator Reassignment & Retry Idempotency
// ============================================================================

test('reassignShelterCoordinator rejects non-Admins and invalid/inactive target coordinator profiles', async () => {
  await assert.rejects(
    () =>
      shelterMod.exports.handler({
        info: { fieldName: 'reassignShelterCoordinator' },
        arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-2' },
        identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
      }),
    /Only Admins/,
  )

  for (const userItem of [
    undefined,
    { id: 'u2', ownerId: 'coord-2', role: 'shelter_coordinator', isActive: false },
    { id: 'u2', ownerId: 'coord-2', role: 'donor', isActive: true },
    { id: 'u2', ownerId: 'other-sub', role: 'shelter_coordinator', isActive: true },
  ]) {
    await withMockDdb(
      async (cmd) => {
        if (cmd instanceof GetCommand) {
          if (cmd.input.TableName === 'ShelterTable') {
            return { Item: { id: 'shl-1', name: 'Oak Shelter', coordinatorUserId: 'coord-1' } }
          }
          if (cmd.input.TableName === 'UserTable') {
            return { Item: userItem }
          }
        }
        if (cmd instanceof QueryCommand) {
          return { Items: [] }
        }
        return {}
      },
      async () => {
        await assert.rejects(
          () =>
            shelterMod.exports.handler({
              info: { fieldName: 'reassignShelterCoordinator' },
              arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-2' },
              identity: { sub: 'admin-1', claims: { 'cognito:groups': ['Admins'] } },
            }),
          /Invalid newCoordinatorUserId/,
        )
      },
    )
  }
})

test('reassignShelterCoordinator acquires lock, reconciles >25 records in fenced chunks, supports retries and unassignment', async () => {
  const txBatches = []
  const shelterUpdates = []

  // Create 30 requests (2 pages), 2 allocations, 2 deliveries -> 34 child items across 2 chunks (25 + 11) + final lock release tx
  const reqPage1 = Array.from({ length: 15 }, (_, i) => ({
    id: `req-${i + 1}`,
    shelterCoordinatorUserId: 'coord-old',
  }))
  const reqPage2 = Array.from({ length: 15 }, (_, i) => ({
    id: `req-${i + 16}`,
    shelterCoordinatorUserId: 'coord-old',
  }))
  const allocs = [
    { id: 'alloc-1', shelterCoordinatorUserId: 'coord-old' },
    { id: 'alloc-2', shelterCoordinatorUserId: 'coord-old' },
  ]
  const dels = [
    { id: 'del-1', shelterCoordinatorUserId: 'coord-old' },
    { id: 'del-2', shelterCoordinatorUserId: 'coord-old' },
  ]

  let postChunkPhase = false

  const res = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'ShelterTable') {
          return {
            Item: { id: 'shl-1', name: 'Harbor Hope', coordinatorUserId: 'coord-old', ownershipVersion: 2 },
          }
        }
        if (cmd.input.TableName === 'UserTable') {
          return {
            Item: {
              id: 'coord-new',
              ownerId: 'coord-new',
              role: 'shelter_coordinator',
              isActive: true,
            },
          }
        }
      }
      if (cmd instanceof UpdateCommand) {
        shelterUpdates.push(cmd.input)
        return {}
      }
      if (cmd instanceof QueryCommand) {
        if (cmd.input.TableName === 'ShelterRequestTable') {
          if (postChunkPhase) {
            return {
              Items: [...reqPage1, ...reqPage2].map((r) => ({
                ...r,
                shelterCoordinatorUserId: 'coord-new',
              })),
            }
          }
          return cmd.input.ExclusiveStartKey
            ? { Items: reqPage2 }
            : { Items: reqPage1, LastEvaluatedKey: { id: 'req-15' } }
        }
        if (cmd.input.TableName === 'AllocationTable') {
          return {
            Items: postChunkPhase
              ? allocs.map((a) => ({ ...a, shelterCoordinatorUserId: 'coord-new' }))
              : allocs,
          }
        }
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Items: postChunkPhase
              ? dels.map((d) => ({ ...d, shelterCoordinatorUserId: 'coord-new' }))
              : dels,
          }
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        txBatches.push(cmd.input.TransactItems)
        if (txBatches.length >= 2) {
          postChunkPhase = true
        }
        return {}
      }
      throw new Error(`Unexpected command: ${cmd.constructor.name}`)
    },
    () =>
      shelterMod.exports.handler({
        info: { fieldName: 'reassignShelterCoordinator' },
        arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-new' },
        identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
      }),
  )

  assert.equal(res.success, true)
  assert.equal(res.previousCoordinatorUserId, 'coord-old')
  assert.equal(res.newCoordinatorUserId, 'coord-new')
  assert.equal(res.ownershipVersion, 4)
  assert.equal(res.lockReleased, true)
  assert.equal(res.requestsUpdated, 30)
  assert.equal(res.allocationsUpdated, 2)
  assert.equal(res.deliveriesUpdated, 2)
  assert.equal(shelterUpdates.length, 1)
  assert.match(shelterUpdates[0].UpdateExpression, /reassignmentInProgress = :trueLock/)
  assert.equal(shelterUpdates[0].ExpressionAttributeValues[':lockedVer'], 3)
  assert.equal(txBatches.length, 3) // 2 child chunks (25 + 11) + 1 final release/audit tx (2)
  assert.equal(txBatches[0].length, 25)
  assert.equal(txBatches[1].length, 11)
  assert.equal(txBatches[0][0].ConditionCheck.TableName, 'ShelterTable')
  assert.match(txBatches[0][0].ConditionCheck.ConditionExpression, /reassignmentLockToken = :expectedLockToken/)
  assert.match(txBatches[0][1].Update.ConditionExpression, /shelterCoordinatorUserId = :expectedSubPrev/)

  const releaseUpdate = txBatches[2][0].Update
  assert.equal(releaseUpdate.TableName, 'ShelterTable')
  assert.match(releaseUpdate.UpdateExpression, /coordinatorUserId = :finalCoord/)
  assert.equal(releaseUpdate.ExpressionAttributeValues[':releasedVer'], 4)
  const activityPut = txBatches[2][1].Put.Item
  assert.equal(activityPut.__typename, 'ActivityLog')
  assert.equal(activityPut.actorUserId, 'admin-sub')
  assert.equal(activityPut.feedScope, 'GLOBAL')

  // Simulate partial-failure retry: previous attempt recorded failure while lock retained; remaining 6 requests need sync
  const retryBatches = []
  let retryVerified = false
  const retryRes = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'ShelterTable') {
          return {
            Item: {
              id: 'shl-1',
              name: 'Harbor Hope',
              coordinatorUserId: 'coord-old',
              ownershipVersion: 3,
              reassignmentInProgress: true,
              reassignmentLockToken: 'lock-failed-1',
              reassignmentStartedAt: new Date().toISOString(),
              reassignmentFailedAt: new Date().toISOString(),
              reassignmentFailureReason: 'Simulated Chunk 2 transient failure',
            },
          }
        }
        return { Item: { id: 'coord-new', ownerId: 'coord-new', role: 'shelter_coordinator', isActive: true } }
      }
      if (cmd instanceof UpdateCommand) {
        assert.equal(cmd.input.ExpressionAttributeValues[':lockedVer'], 4)
        return {}
      }
      if (cmd instanceof QueryCommand) {
        if (cmd.input.TableName === 'ShelterRequestTable') {
          return {
            Items: [
              ...Array.from({ length: 24 }, (_, i) => ({
                id: `req-${i + 1}`,
                shelterCoordinatorUserId: 'coord-new',
              })),
              ...Array.from({ length: 6 }, (_, i) => ({
                id: `req-${i + 25}`,
                shelterCoordinatorUserId: retryVerified ? 'coord-new' : 'coord-old',
              })),
            ],
          }
        }
        return { Items: [] }
      }
      if (cmd instanceof TransactWriteCommand) {
        retryBatches.push(cmd.input.TransactItems)
        retryVerified = true
        return {}
      }
      return {}
    },
    () =>
      shelterMod.exports.handler({
        info: { fieldName: 'reassignShelterCoordinator' },
        arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-new' },
        identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
      }),
  )
  assert.equal(retryRes.requestsUpdated, 6)
  assert.equal(retryRes.lockReleased, true)
  assert.equal(retryBatches.length, 2) // 1 child chunk (ConditionCheck + 6 updates) + 1 release/audit tx
  assert.equal(retryBatches[0].length, 7)
  assert.equal(retryBatches[0][0].ConditionCheck.TableName, 'ShelterTable')

  // Unassignment removes coordinatorUserId & shelterCoordinatorUserId safely via REMOVE
  const unassignBatches = []
  let unassignedPhase = false
  const unassignRes = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        return { Item: { id: 'shl-1', name: 'Harbor Hope', coordinatorUserId: 'coord-new', ownershipVersion: 5 } }
      }
      if (cmd instanceof UpdateCommand) {
        return {}
      }
      if (cmd instanceof QueryCommand) {
        if (cmd.input.TableName === 'ShelterRequestTable') {
          return {
            Items: [
              unassignedPhase ? { id: 'req-1' } : { id: 'req-1', shelterCoordinatorUserId: 'coord-new' },
            ],
          }
        }
        return { Items: [] }
      }
      if (cmd instanceof TransactWriteCommand) {
        unassignBatches.push(cmd.input.TransactItems)
        unassignedPhase = true
        return {}
      }
      return {}
    },
    () =>
      shelterMod.exports.handler({
        info: { fieldName: 'reassignShelterCoordinator' },
        arguments: { shelterId: 'shl-1', newCoordinatorUserId: null },
        identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
      }),
  )
  assert.equal(unassignRes.newCoordinatorUserId, null)
  assert.equal(unassignRes.requestsUpdated, 1)
  assert.match(unassignBatches[0][1].Update.UpdateExpression, /REMOVE shelterCoordinatorUserId/)
  assert.match(unassignBatches[1][0].Update.UpdateExpression, /REMOVE[^\n]*coordinatorUserId/)

  // Concurrent reassignment lock conflict during chunk execution records failure marker without clobbering newer lock
  const markerUpdates = []
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'ShelterTable') {
          return { Item: { id: 'shl-1', name: 'Harbor Hope', coordinatorUserId: 'coord-old', ownershipVersion: 0 } }
        }
        return { Item: { id: 'coord-new', ownerId: 'coord-new', role: 'shelter_coordinator', isActive: true } }
      }
      if (cmd instanceof UpdateCommand) {
        markerUpdates.push(cmd.input)
        return {}
      }
      if (cmd instanceof QueryCommand) {
        if (cmd.input.TableName === 'ShelterRequestTable') {
          return {
            Items: Array.from({ length: 26 }, (_, i) => ({
              id: `req-${i + 1}`,
              shelterCoordinatorUserId: 'coord-old',
            })),
          }
        }
        return { Items: [] }
      }
      if (cmd instanceof TransactWriteCommand) {
        throw txCancelledError('Anchor or child expectedSub condition failed')
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'reassignShelterCoordinator' },
            arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-new' },
            identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
          }),
        /newer reassignment lock/,
      ),
  )
  assert.equal(markerUpdates.length, 2) // 1 lock acquisition + 1 conditional failure marker update
  assert.match(markerUpdates[1].UpdateExpression, /reassignmentFailedAt = :failedAt/)
})

// ============================================================================
// Phase 2 — H1: Volunteer Delivery Manifest Scoped Access
// ============================================================================

test('getMyAssignedDeliveryManifest returns minimal destination fields and blocks unauthorized access', async () => {
  const validManifest = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-1234-AB',
              centreId: 'ctr-1',
              shelterId: 'shl-1',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              status: 'assigned',
              category: 'Winter Coats',
              quantity: 25,
              distanceKm: 4.2,
              scheduledWindow: 'Today 18:00',
              updatedAtLabel: 'Just now',
              notes: 'Use side loading dock',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-1',
              availability: 'on_delivery',
              activeDeliveryId: 'del-1',
            },
          }
        }
        if (cmd.input.TableName === 'ShelterTable') {
          return {
            Item: {
              id: 'shl-1',
              name: 'North Shelter',
              district: 'North',
              address: '12 Pine Rd',
              coordinatorUserId: 'secret-coord-sub',
              contactName: 'Secret Manager',
            },
          }
        }
        if (cmd.input.TableName === 'CollectionCentreTable') {
          return {
            Item: {
              id: 'ctr-1',
              name: 'Central Depot',
              district: 'Central',
              address: '88 Main St',
              adminUserId: 'secret-admin',
            },
          }
        }
      }
      throw new Error(`Unexpected command: ${cmd.constructor.name}`)
    },
    () =>
      dispatchMod.exports.handler({
        info: { fieldName: 'getMyAssignedDeliveryManifest' },
        arguments: { deliveryId: 'del-1' },
        identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
      }),
  )

  assert.equal(validManifest.destinationShelterName, 'North Shelter')
  assert.equal(validManifest.destinationDistrict, 'North')
  assert.equal(validManifest.destinationAddress, '12 Pine Rd')
  assert.equal(validManifest.pickupCentreName, 'Central Depot')
  assert.equal('coordinatorUserId' in validManifest, false)
  assert.equal('contactName' in validManifest, false)
  assert.equal('adminUserId' in validManifest, false)

  // Non-volunteer caller rejected
  await assert.rejects(
    () =>
      dispatchMod.exports.handler({
        info: { fieldName: 'getMyAssignedDeliveryManifest' },
        arguments: { deliveryId: 'del-1' },
        identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
      }),
    /Unauthorized/,
  )

  // Different volunteer rejected
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'DeliveryTable') {
        return {
          Item: {
            id: 'del-1',
            status: 'assigned',
            assignedVolunteerUserId: 'vol-sub-1',
            volunteerId: 'vol-1',
          },
        }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'getMyAssignedDeliveryManifest' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-2', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /only access delivery manifests assigned to your volunteer profile/,
      ),
  )

  // Pending or completed delivery rejected
  for (const blockedStatus of ['pending', 'completed']) {
    await withMockDdb(
      async (cmd) => {
        if (cmd instanceof GetCommand && cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              status: blockedStatus,
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
            },
          }
        }
        return {}
      },
      () =>
        assert.rejects(
          () =>
            dispatchMod.exports.handler({
              info: { fieldName: 'getMyAssignedDeliveryManifest' },
              arguments: { deliveryId: 'del-1' },
              identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
            }),
          /actively assigned deliveries/,
        ),
    )
  }

  // Missing delivery.volunteerId fails closed even if assignedVolunteerUserId matches caller
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'DeliveryTable') {
        return {
          Item: {
            id: 'del-1',
            status: 'assigned',
            assignedVolunteerUserId: 'vol-sub-1',
          },
        }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'getMyAssignedDeliveryManifest' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /requires an active volunteer assignment/,
      ),
  )

  // Stale volunteer activeDeliveryId (reassigned elsewhere) rejected
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              status: 'assigned',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-1',
              availability: 'on_delivery',
              activeDeliveryId: 'del-2',
            },
          }
        }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'getMyAssignedDeliveryManifest' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /stale, unassigned, or has been reassigned/,
      ),
  )
})

// ============================================================================
// Phases 3 & 4 — M1 & M3: Sanitized Operational Donations & Activity Feed
// ============================================================================

test('listOperationalDonations masks individual donor names and restricts access to Admins/Coordinators', async () => {
  await assert.rejects(
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'listOperationalDonations' },
        arguments: {},
        identity: { sub: 'donor-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
    /Unauthorized/,
  )

  const page = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      assert.equal(cmd.input.IndexName, 'byCentre')
      assert.ok(!cmd.input.ProjectionExpression.includes('donorName'))
      assert.ok(!cmd.input.ProjectionExpression.includes('donorUserId'))
      assert.ok(!cmd.input.ProjectionExpression.includes('notes'))
      return {
        Items: [
          {
            id: 'don-1',
            donorType: 'Individual',
            category: 'Winter Coats',
            itemLabel: 'Down Parkas',
            quantityTotal: 30,
            quantityAvailable: 20,
            condition: 'New',
            sizeSummary: 'M/L',
            centreId: 'ctr-1',
            loggedAt: 'Today',
          },
          {
            id: 'don-2',
            donorDisplayLabel: 'Northstar Outerwear Co.',
            donorType: 'Corporate',
            category: 'Winter Coats',
            itemLabel: 'Fleece Jackets',
            quantityTotal: 40,
            quantityAvailable: 40,
            condition: 'New',
            sizeSummary: 'L/XL',
            centreId: 'ctr-1',
            loggedAt: 'Today',
          },
        ],
        LastEvaluatedKey: { id: 'don-2' },
      }
    },
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'listOperationalDonations' },
        arguments: { centreId: 'ctr-1', onlyAvailable: true, limit: 2 },
        identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
      }),
  )

  assert.equal(page.items.length, 2)
  assert.equal(page.items[0].donorDisplayLabel, 'Individual Donor')
  assert.equal('donorName' in page.items[0], false)
  assert.equal('donorUserId' in page.items[0], false)
  assert.equal('notes' in page.items[0], false)
  assert.equal(page.items[1].donorDisplayLabel, 'Northstar Outerwear Co.')
  assert.ok(typeof page.nextToken === 'string' && page.nextToken.length > 0)
})

test('listActivityFeed strips actorUserId and relatedEntityId and supports chronological GSI pagination', async () => {
  const feed = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      assert.equal(cmd.input.IndexName, 'byFeedChronological')
      assert.equal(cmd.input.ScanIndexForward, false)
      assert.ok(!cmd.input.ProjectionExpression.includes('actorUserId'))
      assert.ok(!cmd.input.ProjectionExpression.includes('relatedEntityId'))
      return {
        Items: [
          {
            id: 'act-1',
            type: 'delivery',
            title: 'Delivered coats',
            detail: '20 coats confirmed.',
            timestampLabel: '10m ago',
            createdAt: '2026-12-18T00:00:00.000Z',
          },
        ],
      }
    },
    () =>
      feedMod.exports.handler({
        info: { fieldName: 'listActivityFeed' },
        arguments: { limit: 25 },
        identity: { sub: 'donor-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
  )

  assert.equal(feed.items.length, 1)
  assert.equal('actorUserId' in feed.items[0], false)
  assert.equal('relatedEntityId' in feed.items[0], false)
})

test('listActivityFeed handles a missing resolver info object without throwing a fieldName TypeError', async () => {
  const feed = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      return { Items: [] }
    },
    () =>
      feedMod.exports.handler({
        arguments: { limit: 8 },
        identity: { sub: 'donor-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
  )

  assert.deepEqual(feed.items, [])
  assert.equal(feed.nextToken, null)
})

test('donation operations rejects missing resolver metadata with a diagnostic error', async () => {
  await assert.rejects(
    () => donationMod.exports.handler({ arguments: { limit: 8 } }),
    /Invalid AppSync event: resolver fieldName is missing\./,
  )
  await assert.rejects(
    () => donationMod.exports.handler({ info: {}, arguments: { limit: 8 } }),
    /Invalid AppSync event: resolver fieldName is missing\./,
  )
})

function buildAmplifyAppSyncEvent(typeName, fieldName, args, identity) {
  // Mirrors the exact live Amplify Gen 2 InvokeFn* VTL template (no `info` object).
  return {
    typeName,
    fieldName,
    arguments: args,
    identity,
    source: null,
    request: { headers: {} },
    prev: { result: {} },
  }
}

test('resolveAppSyncFieldName supports info.fieldName and Amplify top-level fieldName', () => {
  const { resolveAppSyncFieldName } = identityMod.exports
  assert.equal(resolveAppSyncFieldName({ info: { fieldName: 'stageAllocation' } }), 'stageAllocation')
  assert.equal(resolveAppSyncFieldName(buildAmplifyAppSyncEvent('Query', 'listOperationalDonations', {})), 'listOperationalDonations')
  assert.equal(resolveAppSyncFieldName({ info: {}, fieldName: 'completeDelivery' }), 'completeDelivery')
  assert.equal(resolveAppSyncFieldName({ info: { fieldName: '  fromInfo  ' }, fieldName: 'fromTop' }), 'fromInfo')
  assert.equal(resolveAppSyncFieldName({ info: { fieldName: '   ' }, fieldName: 'fallbackField' }), undefined)
  assert.equal(resolveAppSyncFieldName({ fieldName: '   ' }), undefined)
  assert.equal(resolveAppSyncFieldName({}), undefined)
  assert.equal(resolveAppSyncFieldName(undefined), undefined)
  assert.equal(resolveAppSyncFieldName({ fieldName: 42 }), undefined)
})

test('all five AppSync Lambda handlers dispatch Amplify Gen 2 top-level fieldName payloads without info', async () => {
  const adminIdentity = { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } }
  const volunteerIdentity = { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } }

  // 1. donation-operations
  const donations = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      return { Items: [] }
    },
    () =>
      donationMod.exports.handler(
        buildAmplifyAppSyncEvent('Query', 'listOperationalDonations', { limit: 10 }, adminIdentity),
      ),
  )
  assert.deepEqual(donations.items, [])

  // 2. allocation-engine
  const recommendations = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      return { Items: [] }
    },
    () =>
      allocMod.exports.handler(
        buildAmplifyAppSyncEvent('Query', 'generateAllocationRecommendations', {}, adminIdentity),
      ),
  )
  assert.deepEqual(recommendations, [])

  // 3. dispatch-delivery (reaches DynamoDB + assignment check, never throws TypeError)
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'DeliveryTable') {
        return {
          Item: {
            id: 'del-1',
            status: 'assigned',
            volunteerId: 'vol-1',
            assignedVolunteerUserId: 'vol-sub-1',
            centreId: 'ctr-1',
            shelterId: 'shl-1',
            trackingCode: 'WG-1',
            category: 'Winter Coats',
            quantity: 5,
            scheduledWindow: 'Today',
          },
        }
      }
      if (cmd instanceof GetCommand && cmd.input.TableName === 'CollectionCentreTable') {
        return {
          Item: {
            id: 'ctr-1',
            name: 'Hub A',
            district: 'Central',
            address: '10 Hub Rd',
          },
        }
      }
      if (cmd instanceof GetCommand && cmd.input.TableName === 'VolunteerTable') {
        return {
          Item: {
            id: 'vol-1',
            userId: 'vol-sub-1',
            availability: 'on_delivery',
            activeDeliveryId: 'del-1',
          },
        }
      }
      if (cmd instanceof GetCommand && cmd.input.TableName === 'ShelterTable') {
        return {
          Item: {
            id: 'shl-1',
            name: 'Oak Shelter',
            district: 'Central',
            address: '100 Main St',
          },
        }
      }
      return {}
    },
    async () => {
      const manifest = await dispatchMod.exports.handler(
        buildAmplifyAppSyncEvent('Query', 'getMyAssignedDeliveryManifest', { deliveryId: 'del-1' }, volunteerIdentity),
      )
      assert.equal(manifest.destinationShelterName, 'Oak Shelter')
    },
  )

  // 4. shelter-operations (dispatches to reassignShelterCoordinator auth check, never throws TypeError)
  await assert.rejects(
    () =>
      shelterMod.exports.handler(
        buildAmplifyAppSyncEvent(
          'Mutation',
          'reassignShelterCoordinator',
          { shelterId: 'shl-1', newCoordinatorUserId: 'coord-2' },
          volunteerIdentity,
        ),
      ),
    /Unauthorized/,
  )

  // 5. activity-feed (dispatches cleanly via top-level fieldName and rejects unsupported top-level fieldName)
  const feed = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      return { Items: [] }
    },
    () =>
      feedMod.exports.handler(
        buildAmplifyAppSyncEvent('Query', 'listActivityFeed', { limit: 8 }, adminIdentity),
      ),
  )
  assert.deepEqual(feed.items, [])

  // Missing or blank metadata rejected consistently on multi-operation handlers
  for (const mod of [donationMod, allocMod, dispatchMod, shelterMod]) {
    await assert.rejects(
      () => mod.exports.handler({ arguments: {}, identity: adminIdentity }),
      /Invalid AppSync event: resolver fieldName is missing\./,
    )
    await assert.rejects(
      () => mod.exports.handler({ info: {}, fieldName: '   ', arguments: {}, identity: adminIdentity }),
      /Invalid AppSync event: resolver fieldName is missing\./,
    )
  }

  // Unsupported top-level fieldName rejected on all five handlers (including activity-feed)
  for (const mod of [donationMod, allocMod, dispatchMod, shelterMod, feedMod]) {
    await assert.rejects(
      () => mod.exports.handler(buildAmplifyAppSyncEvent('Query', 'unknownOperation', {}, adminIdentity)),
      /Unsupported operation: unknownOperation/,
    )
  }
})

// ============================================================================
// Phase 5 — M4 & C1/C2: __typename, Optimistic Concurrency, UpdatedAtLabel
// ============================================================================

test('stageAllocation writes __typename Allocation/Delivery/ActivityLog, valid conditions, and updatedAtLabel', async () => {
  let capturedTx = null
  const result = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DonationTable') {
          return { Item: { id: 'don-1', centreId: 'ctr-1', category: 'Winter Coats', quantityAvailable: 50 } }
        }
        if (cmd.input.TableName === 'ShelterRequestTable') {
          return {
            Item: {
              id: 'req-1',
              shelterId: 'shl-1',
              category: 'Winter Coats',
              quantityRequested: 30,
              quantityFulfilled: 10,
              urgency: 'high',
            },
          }
        }
        if (cmd.input.TableName === 'ShelterTable') {
          return { Item: { id: 'shl-1', name: 'Oak Shelter', district: 'Central', overnightTempC: -5, coordinatorUserId: 'coord-1' } }
        }
        if (cmd.input.TableName === 'CollectionCentreTable') {
          return { Item: { id: 'ctr-1', name: 'Hub A', district: 'Central' } }
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        capturedTx = cmd.input.TransactItems
        return {}
      }
      throw new Error(`Unexpected command: ${cmd.constructor.name}`)
    },
    () =>
      allocMod.exports.handler({
        info: { fieldName: 'stageAllocation' },
        arguments: { requestId: 'req-1', donationId: 'don-1', units: 20 },
        identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
      }),
  )

  assert.equal(result.success, true)
  const [donUpdate, reqUpdate, delPut, allocPut, actPut, shelterAnchor] = capturedTx
  assert.ok(!reqUpdate.Update.ConditionExpression.includes('-'))
  assert.match(reqUpdate.Update.ConditionExpression, /quantityFulfilled = :expectedFulfilled/)
  assert.match(reqUpdate.Update.ConditionExpression, /quantityRequested >= :nextFulfilled/)
  assert.equal(delPut.Put.Item.__typename, 'Delivery')
  assert.ok(typeof delPut.Put.Item.updatedAtLabel === 'string' && delPut.Put.Item.updatedAtLabel.length > 0)
  assert.equal(allocPut.Put.Item.__typename, 'Allocation')
  assert.equal(actPut.Put.Item.__typename, 'ActivityLog')
  assert.equal(actPut.Put.Item.actorUserId, 'admin-sub')
  assert.ok(donUpdate.Update.ConditionExpression.includes('quantityAvailable >= :units'))
  assert.equal(shelterAnchor.ConditionCheck.TableName, 'ShelterTable')
  assert.match(shelterAnchor.ConditionCheck.ConditionExpression, /coordinatorUserId = :expectedSubAnchor/)

  // Invalid units (zero, negative, fractional, excessively large) are strictly rejected without fallback or flooring
  for (const invalidUnits of [0, -5, 2.5, 10001]) {
    await withMockDdb(
      async (cmd) => {
        if (cmd instanceof GetCommand) {
          if (cmd.input.TableName === 'DonationTable') {
            return { Item: { id: 'don-1', centreId: 'ctr-1', category: 'Winter Coats', quantityAvailable: 50 } }
          }
          if (cmd.input.TableName === 'ShelterRequestTable') {
            return {
              Item: {
                id: 'req-1',
                shelterId: 'shl-1',
                category: 'Winter Coats',
                quantityRequested: 30,
                quantityFulfilled: 10,
                urgency: 'high',
              },
            }
          }
        }
        return {}
      },
      () =>
        assert.rejects(
          () =>
            allocMod.exports.handler({
              info: { fieldName: 'stageAllocation' },
              arguments: { requestId: 'req-1', donationId: 'don-1', units: invalidUnits },
              identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
            }),
          /positive integer between 1 and 10000/,
        ),
    )
  }

  // Concurrent DynamoDB transaction failure surfaces safe domain error
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DonationTable') {
          return { Item: { id: 'don-1', centreId: 'ctr-1', category: 'Winter Coats', quantityAvailable: 50 } }
        }
        if (cmd.input.TableName === 'ShelterRequestTable') {
          return {
            Item: {
              id: 'req-1',
              shelterId: 'shl-1',
              category: 'Winter Coats',
              quantityRequested: 30,
              quantityFulfilled: 10,
              urgency: 'high',
            },
          }
        }
        if (cmd.input.TableName === 'ShelterTable') {
          return { Item: { id: 'shl-1', name: 'Oak', district: 'Central', overnightTempC: -5, coordinatorUserId: 'coord-1' } }
        }
        return { Item: { id: 'ctr-1', name: 'Hub A', district: 'Central' } }
      }
      if (cmd instanceof TransactWriteCommand) {
        throw txCancelledError()
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          allocMod.exports.handler({
            info: { fieldName: 'stageAllocation' },
            arguments: { requestId: 'req-1', donationId: 'don-1', units: 10 },
            identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
          }),
        /changed concurrently/,
      ),
  )
})

// ============================================================================
// Phase 6 — M2: Trusted Donation & Shelter Request Mutations
// ============================================================================

test('registerDonation derives donor ownership from caller sub, masks individual labels, and blocks donor spoofing/overflow', async () => {
  let txItems = null
  const created = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'CollectionCentreTable') {
        return { Item: { id: 'ctr-1', name: 'Central Hub', capacityUsed: 40, capacityMax: 100 } }
      }
      if (cmd instanceof TransactWriteCommand) {
        txItems = cmd.input.TransactItems
        return {}
      }
      throw new Error(`Unexpected command: ${cmd.constructor.name}`)
    },
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'registerDonation' },
        arguments: {
          donorName: 'Asha Sharma',
          donorType: 'Individual',
          category: 'Thermal Blankets',
          itemLabel: 'Wool Blankets',
          quantityTotal: 25,
          condition: 'New',
          sizeSummary: 'Single / Double',
          centreId: 'ctr-1',
        },
        identity: { sub: 'donor-sub-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
  )

  assert.equal(created.success, true)
  assert.equal(created.donorDisplayLabel, 'Individual Donor')
  assert.equal(txItems[0].Put.Item.__typename, 'Donation')
  assert.equal(txItems[0].Put.Item.donorUserId, 'donor-sub-1')
  assert.equal(txItems[2].Put.Item.__typename, 'ActivityLog')
  assert.equal(txItems[2].Put.Item.actorUserId, 'donor-sub-1')

  // Spoofing another donorUserId as a Donor must fail
  await assert.rejects(
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'registerDonation' },
        arguments: {
          donorName: 'Asha',
          donorType: 'Individual',
          category: 'Thermal Blankets',
          itemLabel: 'Blankets',
          quantityTotal: 5,
          condition: 'New',
          sizeSummary: 'Standard',
          centreId: 'ctr-1',
          donorUserId: 'victim-sub',
        },
        identity: { sub: 'donor-sub-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
    /under their own identity/,
  )

  // Invalid category & non-integer quantities fail
  await assert.rejects(
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'registerDonation' },
        arguments: {
          donorName: 'Asha',
          donorType: 'Individual',
          category: 'Invalid Category',
          itemLabel: 'Item',
          quantityTotal: 5,
          condition: 'New',
          sizeSummary: 'Standard',
          centreId: 'ctr-1',
        },
        identity: { sub: 'donor-sub-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
    /Invalid item category/,
  )

  await assert.rejects(
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'registerDonation' },
        arguments: {
          donorName: 'Asha',
          donorType: 'Individual',
          category: 'Winter Coats',
          itemLabel: 'Coats',
          quantityTotal: 2.5,
          condition: 'New',
          sizeSummary: 'M',
          centreId: 'ctr-1',
        },
        identity: { sub: 'donor-sub-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
    /positive integer/,
  )

  // Overflow check
  await withMockDdb(
    async () => ({ Item: { id: 'ctr-1', name: 'Central Hub', capacityUsed: 95, capacityMax: 100 } }),
    () =>
      assert.rejects(
        () =>
          donationMod.exports.handler({
            info: { fieldName: 'registerDonation' },
            arguments: {
              donorName: 'Asha',
              donorType: 'Individual',
              category: 'Winter Coats',
              itemLabel: 'Coats',
              quantityTotal: 10,
              condition: 'New',
              sizeSummary: 'M',
              centreId: 'ctr-1',
            },
            identity: { sub: 'donor-sub-1', claims: { 'cognito:groups': ['Donors'] } },
          }),
        /lacks remaining capacity/,
      ),
  )

  // Admin-delegated donation rejects missing, inactive, wrong-role, or mismatched ownerId target profiles
  for (const invalidUser of [
    undefined,
    { id: 'donor-2', ownerId: 'donor-2', role: 'donor', isActive: false },
    { id: 'donor-2', ownerId: 'donor-2', role: 'shelter_coordinator', isActive: true },
    { id: 'donor-2', ownerId: 'other-sub', role: 'donor', isActive: true },
  ]) {
    await withMockDdb(
      async (cmd) => {
        if (cmd instanceof GetCommand && cmd.input.TableName === 'UserTable') {
          return { Item: invalidUser }
        }
        if (cmd instanceof QueryCommand) {
          return { Items: [] }
        }
        return {}
      },
      () =>
        assert.rejects(
          () =>
            donationMod.exports.handler({
              info: { fieldName: 'registerDonation' },
              arguments: {
                donorName: 'Donor Two',
                donorType: 'Individual',
                category: 'Winter Coats',
                itemLabel: 'Coats',
                quantityTotal: 5,
                condition: 'New',
                sizeSummary: 'M',
                centreId: 'ctr-1',
                donorUserId: 'donor-2',
              },
              identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
            }),
          /Invalid donorUserId/,
        ),
    )
  }
})

test('submitShelterRequest & editShelterRequest block cross-shelter writes and enforce authoritative Shelter ownership', async () => {
  // Coordinator attempting to create request for another coordinator's shelter
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'ShelterTable') {
        return { Item: { id: 'shl-other', name: 'Other', coordinatorUserId: 'coord-other' } }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'submitShelterRequest' },
            arguments: {
              shelterId: 'shl-other',
              category: 'Sleeping Bags',
              quantityRequested: 15,
              urgency: 'critical',
              neededBy: 'Tonight',
              notes: 'Urgent sub-zero arrival',
            },
            identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
          }),
        /only create requests for shelters assigned to their account/,
      ),
  )

  // Own shelter succeeds and derives shelterCoordinatorUserId from Shelter
  let submitTx = null
  const created = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'ShelterTable') {
        return { Item: { id: 'shl-1', name: 'Pine Shelter', coordinatorUserId: 'coord-1' } }
      }
      if (cmd instanceof TransactWriteCommand) {
        submitTx = cmd.input.TransactItems
        return {}
      }
      return {}
    },
    () =>
      shelterMod.exports.handler({
        info: { fieldName: 'submitShelterRequest' },
        arguments: {
          shelterId: 'shl-1',
          category: 'Sleeping Bags',
          quantityRequested: 15,
          urgency: 'critical',
          neededBy: 'Tonight',
          notes: 'Urgent need',
        },
        identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
      }),
  )
  assert.equal(created.shelterCoordinatorUserId, 'coord-1')
  assert.equal(submitTx[0].Put.Item.__typename, 'ShelterRequest')
  assert.equal(submitTx[0].Put.Item.shelterCoordinatorUserId, 'coord-1')
  assert.equal(submitTx[1].Put.Item.__typename, 'ActivityLog')

  // editShelterRequest blocks cross-shelter & quantityRequested < quantityFulfilled
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'ShelterRequestTable') {
          return {
            Item: {
              id: 'req-1',
              shelterId: 'shl-1',
              shelterCoordinatorUserId: 'coord-1',
              category: 'Sleeping Bags',
              quantityRequested: 20,
              quantityFulfilled: 12,
              urgency: 'high',
              neededBy: 'Tonight',
              notes: 'Urgent',
            },
          }
        }
        if (cmd.input.TableName === 'ShelterTable') {
          return { Item: { id: 'shl-1', name: 'Pine Shelter', coordinatorUserId: 'coord-1' } }
        }
      }
      return {}
    },
    async () => {
      await assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'editShelterRequest' },
            arguments: { requestId: 'req-1', notes: 'Tamper' },
            identity: { sub: 'coord-attacker', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
          }),
        /only update requests for shelters assigned to their account/,
      )
      await assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'editShelterRequest' },
            arguments: { requestId: 'req-1', quantityRequested: 5 },
            identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
          }),
        /cannot be less than already fulfilled units/,
      )
    },
  )
})

// ============================================================================
// Phase 7 — L2: Volunteer Vehicle & Concurrent Capacity Validation
// ============================================================================

test('assignVolunteerToDelivery enforces vehicle capacity limits, transaction conditions, and conflict failures', async () => {
  // Delivery quantity 55 exceeds ECargoBike cap (40) even if volunteer maxUnitsCapacity was corrupted to 100
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return { Item: { id: 'del-1', trackingCode: 'WG-1', category: 'Winter Coats', quantity: 55, status: 'pending' } }
        }
        return {
          Item: {
            id: 'vol-1',
            userId: 'vol-sub-1',
            name: 'Ravi',
            vehicleType: 'ECargoBike',
            maxUnitsCapacity: 35,
            availability: 'available',
          },
        }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'assignVolunteerToDelivery' },
            arguments: { deliveryId: 'del-1', volunteerId: 'vol-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /exceeds volunteer maxUnitsCapacity/,
      ),
  )

  // Mismatched vehicleType vs maxUnitsCapacity fails
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return { Item: { id: 'del-1', trackingCode: 'WG-1', category: 'Winter Coats', quantity: 20, status: 'pending' } }
        }
        return {
          Item: {
            id: 'vol-1',
            userId: 'vol-sub-1',
            name: 'Ravi',
            vehicleType: 'ECargoBike',
            maxUnitsCapacity: 150,
            availability: 'available',
          },
        }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'assignVolunteerToDelivery' },
            arguments: { deliveryId: 'del-1', volunteerId: 'vol-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /is inconsistent with maxUnitsCapacity/,
      ),
  )

  // Valid assignment enforces transaction conditions & writes updatedAtLabel + ActivityLog
  let dispatchTx = null
  const assigned = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-55',
              centreId: 'ctr-1',
              shelterId: 'shl-1',
              category: 'Winter Coats',
              quantity: 30,
              status: 'pending',
            },
          }
        }
        return {
          Item: {
            id: 'vol-1',
            userId: 'vol-sub-1',
            name: 'Maya',
            vehicleType: 'Hatchback',
            maxUnitsCapacity: 45,
            availability: 'available',
          },
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        dispatchTx = cmd.input.TransactItems
        return {}
      }
      return {}
    },
    () =>
      dispatchMod.exports.handler({
        info: { fieldName: 'assignVolunteerToDelivery' },
        arguments: { deliveryId: 'del-1', volunteerId: 'vol-1' },
        identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
      }),
  )

  assert.equal(assigned.status, 'assigned')
  assert.match(dispatchTx[0].Update.ConditionExpression, /#quantity <= :volMaxCap/)
  assert.match(dispatchTx[1].Update.ConditionExpression, /vehicleType = :expectedVehicle/)
  assert.match(dispatchTx[1].Update.ConditionExpression, /maxUnitsCapacity >= :delQty/)
  assert.ok(dispatchTx[0].Update.ExpressionAttributeValues[':updatedAtLabel'])
  assert.equal(dispatchTx[2].Put.Item.__typename, 'ActivityLog')

  // Concurrent volunteer assignment TransactionCanceledException surfaces clean error
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return { Item: { id: 'del-1', trackingCode: 'WG-55', category: 'Winter Coats', quantity: 30, status: 'pending' } }
        }
        return {
          Item: {
            id: 'vol-1',
            userId: 'vol-sub-1',
            name: 'Maya',
            vehicleType: 'Hatchback',
            maxUnitsCapacity: 45,
            availability: 'available',
          },
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        throw txCancelledError()
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'assignVolunteerToDelivery' },
            arguments: { deliveryId: 'del-1', volunteerId: 'vol-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /availability\/capacity changed concurrently/,
      ),
  )

  // completeDelivery writes updatedAtLabel + __typename ActivityLog and enforces optimistic concurrency on Delivery, Volunteer, and Centre
  let completeTx = null
  const completed = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-55',
              centreId: 'ctr-1',
              shelterId: 'shl-1',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              category: 'Winter Coats',
              quantity: 30,
              status: 'assigned',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-1',
              availability: 'on_delivery',
              activeDeliveryId: 'del-1',
            },
          }
        }
        return { Item: { id: 'ctr-1', capacityUsed: 40, capacityMax: 100 } }
      }
      if (cmd instanceof TransactWriteCommand) {
        completeTx = cmd.input.TransactItems
        return {}
      }
      return {}
    },
    () =>
      dispatchMod.exports.handler({
        info: { fieldName: 'completeDelivery' },
        arguments: { deliveryId: 'del-1' },
        identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
      }),
  )
  assert.equal(completed.status, 'completed')
  assert.match(completeTx[0].Update.ConditionExpression, /#status = :assigned AND volunteerId = :volId/)
  assert.ok(completeTx[0].Update.ExpressionAttributeValues[':updatedAtLabel'])
  assert.equal(completeTx[1].Put.Item.__typename, 'ActivityLog')
  assert.equal(completeTx[1].Put.Item.actorUserId, 'vol-sub-1')
  assert.match(completeTx[2].Update.ConditionExpression, /activeDeliveryId = :expectedDelId/)
  assert.match(completeTx[3].Update.ConditionExpression, /capacityUsed = :expectedUsed/)

  // Retrying an already-completed delivery is rejected without modifying centre capacity
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'DeliveryTable') {
        return { Item: { id: 'del-1', status: 'completed', volunteerId: 'vol-1', assignedVolunteerUserId: 'vol-sub-1' } }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'completeDelivery' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /Only assigned deliveries can be marked completed/,
      ),
  )

  // Concurrent registerDonation altering CollectionCentre.capacityUsed cancels completeDelivery safely
  let sharedCentreCapacity = 40
  let completeAttempts = 0
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'CollectionCentreTable') {
          return { Item: { id: 'ctr-1', name: 'Central', capacityUsed: sharedCentreCapacity, capacityMax: 100 } }
        }
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-55',
              centreId: 'ctr-1',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              category: 'Winter Coats',
              quantity: 30,
              status: 'assigned',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return { Item: { id: 'vol-1', userId: 'vol-sub-1', availability: 'on_delivery', activeDeliveryId: 'del-1' } }
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        const centreUpdate = cmd.input.TransactItems.find(
          (i) => i.Update?.TableName === 'CollectionCentreTable',
        )
        if (centreUpdate) {
          const expected = centreUpdate.Update.ExpressionAttributeValues[':expectedUsed']
          // Simulate concurrent registerDonation incrementing capacityUsed just before completeDelivery commits
          if (completeAttempts === 0) {
            completeAttempts++
            sharedCentreCapacity = 55
          }
          if (expected !== sharedCentreCapacity) {
            throw txCancelledError('CollectionCentre capacityUsed mismatch')
          }
        }
        return {}
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'completeDelivery' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /collection centre capacity changed concurrently/,
      ),
  )
})

// ============================================================================
// Phase F Regression Suite (F1–F7 Concurrency, Least Privilege, Pagination & Scans)
// Note: Tests execute real bundled TypeScript Lambda handlers against mocked AWS SDK clients;
// live AWS runtime testing requires an isolated sandbox deployment.
// ============================================================================

test('postConfirmation creates User profile directly in DynamoDB, supports SSM resolution and idempotent retries', async () => {
  const savedUsers = new Map()
  const cognitoCalls = []
  const ssmCalls = []

  const origUserTable = process.env.USER_TABLE_NAME
  delete process.env.USER_TABLE_NAME
  process.env.USER_TABLE_NAME_SSM_PATH = '/amplify/warmthgrid/ns/env/sandbox/POST_CONFIRMATION_USER_TABLE_NAME'

  try {
    await withMockAwsClients(
      {
        ssmSend: async (cmd) => {
          ssmCalls.push(cmd.input)
          return { Parameter: { Value: 'UserTableFromSsm' } }
        },
        cognitoSend: async (cmd) => {
          cognitoCalls.push(cmd.input)
          return {}
        },
      },
      () =>
        withMockDdb(
          async (cmd) => {
            assert.equal(cmd.input.TableName, 'UserTableFromSsm')
            if (cmd instanceof GetCommand) {
              return { Item: savedUsers.get(cmd.input.Key.id) }
            }
            if (cmd instanceof PutCommand) {
              assert.equal(cmd.input.ConditionExpression, 'attribute_not_exists(id)')
              assert.equal(cmd.input.Item.__typename, 'User')
              assert.equal(cmd.input.Item.role, 'donor')
              assert.equal(cmd.input.Item.ownerId, cmd.input.Item.id)
              assert.equal(cmd.input.Item.isActive, true)
              if (savedUsers.has(cmd.input.Item.id)) {
                throw conditionalCheckError()
              }
              savedUsers.set(cmd.input.Item.id, cmd.input.Item)
              return {}
            }
            throw new Error(`Unexpected DDB command: ${cmd.constructor.name}`)
          },
          async () => {
            const event = {
              triggerSource: 'PostConfirmation_ConfirmSignUp',
              userName: 'asha-user',
              request: {
                userAttributes: {
                  sub: 'user-sub-1',
                  email: 'asha@example.org',
                  name: 'Asha Sharma',
                },
              },
            }

            // 1. Fresh signup creates profile + assigns Donors group
            await postMod.exports.handler(event)
            assert.equal(savedUsers.get('user-sub-1')?.role, 'donor')
            assert.equal(cognitoCalls.length, 1)
            assert.equal(cognitoCalls[0].GroupName, 'Donors')
            assert.equal(ssmCalls.length, 1)

            // 2. Duplicate/existing user skips PutItem idempotently (even if admin changed role)
            savedUsers.get('user-sub-1').role = 'shelter_coordinator'
            await postMod.exports.handler({
              ...event,
              triggerSource: 'PostConfirmation_ConfirmForgotPassword',
            })
            assert.equal(savedUsers.get('user-sub-1').role, 'shelter_coordinator')
            assert.equal(cognitoCalls.length, 1) // Never adds group on forgot-password trigger
          },
        ),
    )

    // 3. Simulate concurrent race where GetCommand initially misses, PutCommand hits ConditionalCheckFailedException,
    // and verification GetCommand confirms record was inserted by peer invocation.
    let getCount = 0
    await withMockAwsClients(
      {
        cognitoSend: async () => ({}),
      },
      () =>
        withMockDdb(
          async (cmd) => {
            if (cmd instanceof GetCommand) {
              getCount += 1
              return getCount === 1
                ? { Item: undefined }
                : { Item: { id: 'user-race-1', role: 'donor', ownerId: 'user-race-1', isActive: true } }
            }
            if (cmd instanceof PutCommand) {
              throw conditionalCheckError('Concurrent PutItem collision')
            }
            throw new Error(`Unexpected command: ${cmd.constructor.name}`)
          },
          () =>
            postMod.exports.handler({
              triggerSource: 'PostConfirmation_ConfirmSignUp',
              userName: 'race-user',
              request: {
                userAttributes: {
                  sub: 'user-race-1',
                  email: 'race@example.org',
                },
              },
            }),
        ),
    )
    assert.equal(getCount, 2)
  } finally {
    if (origUserTable !== undefined) {
      process.env.USER_TABLE_NAME = origUserTable
    }
    delete process.env.USER_TABLE_NAME_SSM_PATH
  }
})

test('reassignShelterCoordinator fencing prevents concurrent reassignments, locked writes, stale workers, and orphan records', async () => {
  const shelters = new Map([
    [
      'shl-1',
      {
        id: 'shl-1',
        name: 'Cedar Shelter',
        district: 'Central',
        overnightTempC: -3,
        coordinatorUserId: 'coord-old',
        ownershipVersion: 0,
        reassignmentInProgress: false,
      },
    ],
  ])
  const requests = new Map([
    ['req-1', { id: 'req-1', shelterId: 'shl-1', shelterCoordinatorUserId: 'coord-old', category: 'Winter Coats', quantityRequested: 20, quantityFulfilled: 0, urgency: 'high', neededBy: 'Tonight', notes: 'Initial' }],
  ])
  const allocations = new Map([
    ['alloc-1', { id: 'alloc-1', shelterId: 'shl-1', shelterCoordinatorUserId: 'coord-old', status: 'approved' }],
  ])
  const deliveries = new Map([
    ['del-1', { id: 'del-1', shelterId: 'shl-1', shelterCoordinatorUserId: 'coord-old', status: 'pending' }],
  ])
  const donations = new Map([
    ['don-1', { id: 'don-1', centreId: 'ctr-1', category: 'Winter Coats', quantityAvailable: 50 }],
  ])
  const centres = new Map([
    ['ctr-1', { id: 'ctr-1', name: 'Central Hub', district: 'Central' }],
  ])
  const users = new Map([
    ['coord-old', { id: 'coord-old', ownerId: 'coord-old', role: 'shelter_coordinator', isActive: true }],
    ['coord-new', { id: 'coord-new', ownerId: 'coord-new', role: 'shelter_coordinator', isActive: true }],
    ['coord-3', { id: 'coord-3', ownerId: 'coord-3', role: 'shelter_coordinator', isActive: true }],
  ])
  const activities = []

  const getMap = (tableName) => {
    switch (tableName) {
      case 'ShelterTable': return shelters
      case 'ShelterRequestTable': return requests
      case 'AllocationTable': return allocations
      case 'DeliveryTable': return deliveries
      case 'DonationTable': return donations
      case 'CollectionCentreTable': return centres
      case 'UserTable': return users
      default: return null
    }
  }

  let failChunkHook = null
  let pauseAfterLockHook = null
  let pauseBeforeTxHook = null

  const statefulMock = async (cmd) => {
    if (cmd instanceof GetCommand) {
      const m = getMap(cmd.input.TableName)
      return { Item: m ? (m.get(cmd.input.Key.id) ? structuredClone(m.get(cmd.input.Key.id)) : undefined) : undefined }
    }
    if (cmd instanceof QueryCommand) {
      if (cmd.input.IndexName === 'byShelter') {
        const m = getMap(cmd.input.TableName)
        const sid = cmd.input.ExpressionAttributeValues[':shelterId']
        return { Items: [...m.values()].filter((x) => x.shelterId === sid).map((x) => structuredClone(x)) }
      }
      return { Items: [] }
    }
    if (cmd instanceof UpdateCommand) {
      if (cmd.input.TableName === 'ShelterTable') {
        const shl = shelters.get(cmd.input.Key.id)
        const vals = cmd.input.ExpressionAttributeValues
        const cond = cmd.input.ConditionExpression
        if (cond.includes(':falseLock') && shl.reassignmentInProgress === true) {
          throw conditionalCheckError('Lock already held')
        }
        if (cond.includes('reassignmentInProgress = :trueLock') && shl.reassignmentInProgress !== true) {
          throw conditionalCheckError('Lock not held')
        }
        if (vals[':expectedVer'] != null && (shl.ownershipVersion ?? 0) !== vals[':expectedVer']) {
          throw conditionalCheckError('Version mismatch')
        }
        if (vals[':lockedVer'] != null && cond.includes('ownershipVersion = :lockedVer') && shl.ownershipVersion !== vals[':lockedVer']) {
          throw conditionalCheckError('Locked version mismatch')
        }
        if (vals[':expectedLockToken'] != null && shl.reassignmentLockToken !== vals[':expectedLockToken']) {
          throw conditionalCheckError('Lock token mismatch')
        }
        // Apply lock or failure fields
        if (vals[':failedAt']) {
          shl.reassignmentFailedAt = vals[':failedAt']
          shl.reassignmentFailureReason = vals[':reason']
          shl.updatedAt = vals[':failedAt']
        } else {
          shl.reassignmentInProgress = true
          shl.reassignmentLockToken = vals[':lockToken']
          shl.reassignmentStartedAt = vals[':lockNow']
          shl.reassignmentActorUserId = vals[':actorSub']
          shl.ownershipVersion = vals[':lockedVer']
          shl.updatedAt = vals[':lockNow']
          shl.reassignmentTargetCoordinatorUserId = vals[':targetCoord']
          delete shl.reassignmentFailedAt
          delete shl.reassignmentFailureReason
          if (pauseAfterLockHook) {
            const hook = pauseAfterLockHook
            pauseAfterLockHook = null
            await hook()
          }
        }
        return {}
      }
    }
    if (cmd instanceof TransactWriteCommand) {
      if (pauseBeforeTxHook) {
        await pauseBeforeTxHook(cmd.input.TransactItems)
      }
      if (failChunkHook && failChunkHook(cmd.input.TransactItems)) {
        throw txCancelledError('Simulated transient chunk error')
      }
      // Validate conditions before applying writes atomically
      const shl = shelters.get('shl-1')
      for (const item of cmd.input.TransactItems) {
        if (item.ConditionCheck?.TableName === 'ShelterTable') {
          const vals = item.ConditionCheck.ExpressionAttributeValues
          const cond = item.ConditionCheck.ConditionExpression
          if (cond.includes(':expectedLockToken')) {
            if (!shl.reassignmentInProgress || shl.reassignmentLockToken !== vals[':expectedLockToken'] || shl.ownershipVersion !== vals[':lockedVer']) {
              throw txCancelledError('Stale lock token or version')
            }
          } else {
            if (shl.reassignmentInProgress === true) {
              throw txCancelledError('Shelter is currently reassigning')
            }
            if ((shl.ownershipVersion ?? 0) !== vals[':expectedVer']) {
              throw txCancelledError('Shelter ownershipVersion mismatch')
            }
          }
        }
        if (item.Update?.TableName === 'ShelterTable') {
          const vals = item.Update.ExpressionAttributeValues
          if (!shl.reassignmentInProgress || shl.reassignmentLockToken !== vals[':expectedLockToken'] || shl.ownershipVersion !== vals[':lockedVer']) {
            throw txCancelledError('Lock release token mismatch')
          }
        }
      }
      // Commit writes
      for (const item of cmd.input.TransactItems) {
        if (item.Put?.TableName === 'ActivityLogTable') {
          activities.push(item.Put.Item)
        } else if (item.Put) {
          getMap(item.Put.TableName).set(item.Put.Item.id, item.Put.Item)
        } else if (item.Update?.TableName === 'ShelterTable') {
          const vals = item.Update.ExpressionAttributeValues
          shl.reassignmentInProgress = false
          shl.ownershipVersion = vals[':releasedVer']
          shl.coordinatorUserId = vals[':finalCoord']
          delete shl.reassignmentLockToken
          delete shl.reassignmentTargetCoordinatorUserId
          delete shl.reassignmentFailedAt
        } else if (item.Update) {
          const rec = getMap(item.Update.TableName)?.get(item.Update.Key.id)
          if (rec && item.Update.ExpressionAttributeValues[':coordSub']) {
            rec.shelterCoordinatorUserId = item.Update.ExpressionAttributeValues[':coordSub']
          }
        }
      }
      return {}
    }
    throw new Error(`Unhandled command ${cmd.constructor.name}`)
  }

  // While reassignment holds the lock, test:
  // (a) Second Admin reassignment rejected (#7)
  // (b) Concurrent submitShelterRequest rejected (#5)
  // (c) Concurrent stageAllocation rejected (#6)
  // (d) Request committed BEFORE lock acquisition IS picked up by post-lock query (#9)
  await withMockDdb(statefulMock, async () => {
    // Request created right before lock acquisition
    const preLockReq = await shelterMod.exports.handler({
      info: { fieldName: 'submitShelterRequest' },
      arguments: {
        shelterId: 'shl-1',
        category: 'Winter Coats',
        quantityRequested: 10,
        urgency: 'critical',
        neededBy: 'Tonight',
        notes: 'Created immediately before lock',
      },
      identity: { sub: 'coord-old', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
    })
    assert.equal(preLockReq.shelterCoordinatorUserId, 'coord-old')

    let midFlightChecksRan = false
    pauseAfterLockHook = async () => {
      midFlightChecksRan = true
      await assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'reassignShelterCoordinator' },
            arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-3' },
            identity: { sub: 'admin-2', claims: { 'cognito:groups': ['Admins'] } },
          }),
        /already in progress/,
      )
      await assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'submitShelterRequest' },
            arguments: {
              shelterId: 'shl-1',
              category: 'Winter Coats',
              quantityRequested: 5,
              urgency: 'high',
              neededBy: 'Tomorrow',
              notes: 'Blocked while locked',
            },
            identity: { sub: 'coord-old', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
          }),
        /reassignment is currently in progress/,
      )
      await assert.rejects(
        () =>
          allocMod.exports.handler({
            info: { fieldName: 'stageAllocation' },
            arguments: { requestId: 'req-1', donationId: 'don-1', units: 5 },
            identity: { sub: 'admin-2', claims: { 'cognito:groups': ['Admins'] } },
          }),
        /reassignment is currently in progress/,
      )
    }

    const result = await shelterMod.exports.handler({
      info: { fieldName: 'reassignShelterCoordinator' },
      arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-new' },
      identity: { sub: 'admin-1', claims: { 'cognito:groups': ['Admins'] } },
    })
    assert.equal(midFlightChecksRan, true)
    assert.equal(result.lockReleased, true)
    assert.equal(shelters.get('shl-1').coordinatorUserId, 'coord-new')
    assert.equal(shelters.get('shl-1').reassignmentInProgress, false)
    // Zero orphaned records: preLockReq + req-1 + alloc-1 + del-1 all belong strictly to coord-new!
    for (const req of requests.values()) {
      assert.equal(req.shelterCoordinatorUserId, 'coord-new')
    }
    assert.equal(allocations.get('alloc-1').shelterCoordinatorUserId, 'coord-new')
    assert.equal(deliveries.get('del-1').shelterCoordinatorUserId, 'coord-new')

    // Multi-chunk (>25 items) failure retains lock until recovery, and stale worker fails after forceTakeover
    for (let k = 2; k <= 28; k += 1) {
      requests.set(`req-extra-${k}`, {
        id: `req-extra-${k}`,
        shelterId: 'shl-1',
        shelterCoordinatorUserId: 'coord-new',
        category: 'Winter Coats',
        quantityRequested: 5,
        quantityFulfilled: 0,
        urgency: 'high',
        neededBy: 'Soon',
        notes: 'Extra child',
      })
    }

    failChunkHook = (items) => items.some((i) => i.Update?.TableName === 'DeliveryTable')
    await assert.rejects(
      () =>
        shelterMod.exports.handler({
          info: { fieldName: 'reassignShelterCoordinator' },
          arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-3' },
          identity: { sub: 'admin-1', claims: { 'cognito:groups': ['Admins'] } },
        }),
      /newer reassignment lock/,
    )
    assert.equal(shelters.get('shl-1').reassignmentInProgress, true)
    assert.ok(shelters.get('shl-1').reassignmentFailedAt)
    assert.equal(shelters.get('shl-1').coordinatorUserId, 'coord-new')

    failChunkHook = null
    const recovered = await shelterMod.exports.handler({
      info: { fieldName: 'reassignShelterCoordinator' },
      arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-3' },
      identity: { sub: 'admin-2', claims: { 'cognito:groups': ['Admins'] } },
    })
    assert.equal(recovered.lockReleased, true)
    assert.equal(shelters.get('shl-1').reassignmentInProgress, false)
    assert.equal(shelters.get('shl-1').coordinatorUserId, 'coord-3')
    for (const req of requests.values()) {
      assert.equal(req.shelterCoordinatorUserId, 'coord-3')
    }
    assert.equal(deliveries.get('del-1').shelterCoordinatorUserId, 'coord-3')

    // Stale multi-chunk worker rejected cleanly when forceTakeover bumps reassignmentLockToken + ownershipVersion
    let txSeq = 0
    let takeoverCompleted = false
    pauseBeforeTxHook = async (items) => {
      if (items[0]?.ConditionCheck?.TableName === 'ShelterTable') {
        txSeq += 1
        if (txSeq === 2 && !takeoverCompleted) {
          // Right before stale Worker 1 sends Chunk 2, Admin 2 executes forceTakeover back to coord-new!
          takeoverCompleted = true
          pauseBeforeTxHook = null
          const takeoverRes = await shelterMod.exports.handler({
            info: { fieldName: 'reassignShelterCoordinator' },
            arguments: {
              shelterId: 'shl-1',
              newCoordinatorUserId: 'coord-new',
              forceTakeover: true,
            },
            identity: { sub: 'admin-2', claims: { 'cognito:groups': ['Admins'] } },
          })
          assert.equal(takeoverRes.lockReleased, true)
        }
      }
    }

    await assert.rejects(
      () =>
        shelterMod.exports.handler({
          info: { fieldName: 'reassignShelterCoordinator' },
          arguments: { shelterId: 'shl-1', newCoordinatorUserId: 'coord-old' },
          identity: { sub: 'admin-1', claims: { 'cognito:groups': ['Admins'] } },
        }),
      /newer reassignment lock/,
    )
    assert.equal(takeoverCompleted, true)
    assert.equal(shelters.get('shl-1').coordinatorUserId, 'coord-new')
    assert.equal(shelters.get('shl-1').reassignmentInProgress, false)
    for (const req of requests.values()) {
      assert.equal(req.shelterCoordinatorUserId, 'coord-new')
    }
  })

  // Direct ConditionCheck race: submitShelterRequest reads unlocked Shelter, lock starts before Put commits -> fencing fails
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'ShelterTable') {
        return {
          Item: {
            id: 'shl-1',
            name: 'Cedar Shelter',
            coordinatorUserId: 'coord-old',
            ownershipVersion: 1,
            reassignmentInProgress: false,
          },
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        const fence = cmd.input.TransactItems.find((i) => i.ConditionCheck?.TableName === 'ShelterTable')
        assert.match(fence.ConditionCheck.ConditionExpression, /reassignmentInProgress = :falseLock/)
        assert.match(fence.ConditionCheck.ConditionExpression, /ownershipVersion = :expectedVer/)
        throw txCancelledError('Lock acquired before submit committed')
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          shelterMod.exports.handler({
            info: { fieldName: 'submitShelterRequest' },
            arguments: {
              shelterId: 'shl-1',
              category: 'Winter Coats',
              quantityRequested: 4,
              urgency: 'moderate',
              neededBy: 'Next week',
              notes: 'Raced with lock acquisition',
            },
            identity: { sub: 'coord-old', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
          }),
        /concurrent coordinator reassignment/,
      ),
  )
})

test('manifest access and completeDelivery fail closed on null activeDeliveryId, wrong availability, and mid-completion volunteer reassignment', async () => {
  // 1. Manifest with activeDeliveryId: null fails closed (#10)
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              status: 'assigned',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              shelterId: 'shl-1',
              centreId: 'ctr-1',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-1',
              availability: 'on_delivery',
              activeDeliveryId: null,
            },
          }
        }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'getMyAssignedDeliveryManifest' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /stale, unassigned, or has been reassigned/,
      ),
  )

  // 2. Manifest with volunteer availability !== on_delivery fails closed (#11)
  for (const badAvail of ['available', 'off_duty']) {
    await withMockDdb(
      async (cmd) => {
        if (cmd instanceof GetCommand) {
          if (cmd.input.TableName === 'DeliveryTable') {
            return {
              Item: {
                id: 'del-1',
                status: 'assigned',
                volunteerId: 'vol-1',
                assignedVolunteerUserId: 'vol-sub-1',
              },
            }
          }
          if (cmd.input.TableName === 'VolunteerTable') {
            return {
              Item: {
                id: 'vol-1',
                userId: 'vol-sub-1',
                availability: badAvail,
                activeDeliveryId: 'del-1',
              },
            }
          }
        }
        return {}
      },
      () =>
        assert.rejects(
          () =>
            dispatchMod.exports.handler({
              info: { fieldName: 'getMyAssignedDeliveryManifest' },
              arguments: { deliveryId: 'del-1' },
              identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
            }),
          /stale, unassigned, or has been reassigned/,
        ),
    )
  }

  // 3. completeDelivery fails when Volunteer.userId does not match callerSub (#12)
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-77',
              centreId: 'ctr-1',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              quantity: 10,
              category: 'Winter Coats',
              status: 'assigned',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-2',
              availability: 'on_delivery',
              activeDeliveryId: 'del-1',
            },
          }
        }
        return { Item: { id: 'ctr-1', capacityUsed: 30, capacityMax: 100 } }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'completeDelivery' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /Volunteer profile userId does not match/,
      ),
  )

  // 4. Mid-completion volunteer reassignment triggers TransactionCanceledException (#12)
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-77',
              centreId: 'ctr-1',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              quantity: 10,
              category: 'Winter Coats',
              status: 'assigned',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-1',
              availability: 'on_delivery',
              activeDeliveryId: 'del-1',
            },
          }
        }
        return { Item: { id: 'ctr-1', capacityUsed: 30, capacityMax: 100 } }
      }
      if (cmd instanceof TransactWriteCommand) {
        const delUp = cmd.input.TransactItems[0].Update
        assert.match(delUp.ConditionExpression, /assignedVolunteerUserId = :expectedAssignedSub/)
        assert.match(cmd.input.TransactItems[2].Update.ConditionExpression, /userId = :expectedVolSub/)
        throw txCancelledError('Volunteer reassigned before completion committed')
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'completeDelivery' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /changed concurrently/,
      ),
  )

  // 5. Silent capacity clamping removed: capacityUsed < delivery.quantity throws explicit accounting error
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-77',
              centreId: 'ctr-1',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              quantity: 35,
              category: 'Winter Coats',
              status: 'assigned',
            },
          }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return {
            Item: {
              id: 'vol-1',
              userId: 'vol-sub-1',
              availability: 'on_delivery',
              activeDeliveryId: 'del-1',
            },
          }
        }
        return { Item: { id: 'ctr-1', capacityUsed: 20, capacityMax: 100 } }
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          dispatchMod.exports.handler({
            info: { fieldName: 'completeDelivery' },
            arguments: { deliveryId: 'del-1' },
            identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
          }),
        /capacityUsed \(20\) is less than delivery quantity \(35\)/,
      ),
  )

  // 6. Trusted Admin unassignDeliveryVolunteer & setVolunteerAvailability enforce state invariants
  let unassignTx = null
  const unassigned = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          return {
            Item: {
              id: 'del-1',
              trackingCode: 'WG-77',
              volunteerId: 'vol-1',
              assignedVolunteerUserId: 'vol-sub-1',
              status: 'assigned',
            },
          }
        }
        return {
          Item: {
            id: 'vol-1',
            name: 'Ravi',
            availability: 'on_delivery',
            activeDeliveryId: 'del-1',
          },
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        unassignTx = cmd.input.TransactItems
        return {}
      }
      return {}
    },
    () =>
      dispatchMod.exports.handler({
        info: { fieldName: 'unassignDeliveryVolunteer' },
        arguments: { deliveryId: 'del-1', reason: 'Vehicle breakdown' },
        identity: { sub: 'admin-sub', claims: { 'cognito:groups': ['Admins'] } },
      }),
  )
  assert.equal(unassigned.status, 'pending')
  assert.match(unassignTx[0].Update.UpdateExpression, /REMOVE volunteerId, assignedVolunteerUserId/)
  assert.equal(unassignTx[2].Put.Item.feedScope, 'GLOBAL')

  await assert.rejects(
    () =>
      dispatchMod.exports.handler({
        info: { fieldName: 'setVolunteerAvailability' },
        arguments: {
          volunteerId: 'vol-1',
          availability: 'off_duty',
          vehicleType: 'CargoVan',
          maxUnitsCapacity: 200,
        },
        identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
      }),
    /Only Admins can update volunteer vehicleType/,
  )
})

test('concurrent duplicate completeDelivery and symmetric registerDonation vs completeDelivery prevent double capacity updates', async () => {
  // Stateful store for atomic Delivery / Volunteer / CollectionCentre transitions
  const state = {
    delivery: {
      id: 'del-1',
      trackingCode: 'WG-88',
      centreId: 'ctr-1',
      volunteerId: 'vol-1',
      assignedVolunteerUserId: 'vol-sub-1',
      category: 'Thermal Blankets',
      quantity: 20,
      status: 'assigned',
    },
    volunteer: {
      id: 'vol-1',
      userId: 'vol-sub-1',
      availability: 'on_delivery',
      activeDeliveryId: 'del-1',
      completedDeliveries: 3,
    },
    centre: {
      id: 'ctr-1',
      name: 'Central Hub',
      capacityUsed: 60,
      capacityMax: 100,
      status: 'open',
    },
  }

  let barrierResolve
  let getDeliveryArrivals = 0
  const barrierPromise = new Promise((r) => {
    barrierResolve = r
  })

  // Force both concurrent completeDelivery callers to pass GetCommand(DeliveryTable) simultaneously before either commits
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand) {
        if (cmd.input.TableName === 'DeliveryTable') {
          getDeliveryArrivals += 1
          const snap = structuredClone(state.delivery)
          if (getDeliveryArrivals === 2) {
            barrierResolve()
          } else {
            await barrierPromise
          }
          return { Item: snap }
        }
        if (cmd.input.TableName === 'VolunteerTable') {
          return { Item: structuredClone(state.volunteer) }
        }
        if (cmd.input.TableName === 'CollectionCentreTable') {
          return { Item: structuredClone(state.centre) }
        }
      }
      if (cmd instanceof TransactWriteCommand) {
        const delVals = cmd.input.TransactItems[0].Update.ExpressionAttributeValues
        const cenVals = cmd.input.TransactItems[3].Update.ExpressionAttributeValues
        if (
          state.delivery.status !== delVals[':assigned'] ||
          state.volunteer.availability !== 'on_delivery' ||
          state.volunteer.activeDeliveryId !== 'del-1' ||
          state.centre.capacityUsed !== cenVals[':expectedUsed']
        ) {
          throw txCancelledError('Concurrent duplicate completion conflict')
        }
        state.delivery.status = 'completed'
        state.volunteer.availability = 'available'
        state.volunteer.activeDeliveryId = null
        state.volunteer.completedDeliveries += 1
        state.centre.capacityUsed = cenVals[':used']
        return {}
      }
      return {}
    },
    async () => {
      const results = await Promise.allSettled([
        dispatchMod.exports.handler({
          info: { fieldName: 'completeDelivery' },
          arguments: { deliveryId: 'del-1' },
          identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
        }),
        dispatchMod.exports.handler({
          info: { fieldName: 'completeDelivery' },
          arguments: { deliveryId: 'del-1' },
          identity: { sub: 'vol-sub-1', claims: { 'cognito:groups': ['Volunteers'] } },
        }),
      ])
      const fulfilled = results.filter((r) => r.status === 'fulfilled')
      const rejected = results.filter((r) => r.status === 'rejected')
      assert.equal(fulfilled.length, 1)
      assert.equal(rejected.length, 1)
      assert.match(rejected[0].reason.message, /changed concurrently/)
      assert.equal(state.centre.capacityUsed, 40) // Decremented strictly ONCE
      assert.equal(state.volunteer.completedDeliveries, 4) // Incremented strictly ONCE
    },
  )

  // Symmetric case: registerDonation reads capacityUsed=40, completeDelivery decrements to 20 first -> registerDonation cancels
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof GetCommand && cmd.input.TableName === 'CollectionCentreTable') {
        return { Item: { id: 'ctr-1', name: 'Central Hub', capacityUsed: 40, capacityMax: 100 } }
      }
      if (cmd instanceof TransactWriteCommand) {
        const cenUpdate = cmd.input.TransactItems[1].Update
        assert.match(cenUpdate.ConditionExpression, /capacityUsed = :expectedUsed/)
        throw txCancelledError('Centre capacity changed concurrently via completeDelivery')
      }
      return {}
    },
    () =>
      assert.rejects(
        () =>
          donationMod.exports.handler({
            info: { fieldName: 'registerDonation' },
            arguments: {
              donorName: 'Cozy Corp',
              donorType: 'Corporate',
              category: 'Winter Coats',
              itemLabel: 'Parkas',
              quantityTotal: 15,
              condition: 'New',
              sizeSummary: 'M/L',
              centreId: 'ctr-1',
            },
            identity: { sub: 'donor-sub-1', claims: { 'cognito:groups': ['Donors'] } },
          }),
        /capacity changed concurrently/,
      ),
  )
})

test('listOperationalDonations eliminates ScanCommand, fills sparse pages via indexed queries, and rejects mismatched cursors', async () => {
  // 1. Multi-page byCentre query with category filter: first DDB page has 0 matching category items (sparse),
  // second page supplies remaining matching items -> returned page reaches requested limit cleanly without empty nextToken trap.
  let queryCalls = 0
  const page1 = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      assert.equal(cmd.input.IndexName, 'byCentre')
      assert.match(cmd.input.KeyConditionExpression, /quantityAvailable > :zero/)
      assert.ok(!cmd.input.ProjectionExpression.includes('donorName'))
      assert.ok(!cmd.input.ProjectionExpression.includes('donorUserId'))
      assert.ok(!cmd.input.ProjectionExpression.includes('notes'))
      queryCalls += 1
      if (queryCalls === 1) {
        return { Items: [], LastEvaluatedKey: { id: 'skipped-1' } }
      }
      return {
        Items: [
          {
            id: 'don-10',
            donorType: 'Individual',
            category: 'Winter Coats',
            itemLabel: 'Coats A',
            quantityTotal: 10,
            quantityAvailable: 5,
            condition: 'New',
            sizeSummary: 'M',
            centreId: 'ctr-1',
            loggedAt: 'Today',
          },
          {
            id: 'don-11',
            donorType: 'Corporate',
            donorDisplayLabel: 'WarmCo',
            category: 'Winter Coats',
            itemLabel: 'Coats B',
            quantityTotal: 20,
            quantityAvailable: 12,
            condition: 'New',
            sizeSummary: 'L',
            centreId: 'ctr-1',
            loggedAt: 'Today',
          },
        ],
        LastEvaluatedKey: { id: 'don-11' },
      }
    },
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'listOperationalDonations' },
        arguments: { centreId: 'ctr-1', category: 'Winter Coats', onlyAvailable: true, limit: 2 },
        identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
      }),
  )
  assert.equal(queryCalls, 2)
  assert.equal(page1.items.length, 2)
  assert.ok(page1.nextToken)

  // 2. Reusing page1 cursor against a DIFFERENT query mode, centre, category, or availability filter rejects strictly (#16)
  for (const mismatchedArgs of [
    { centreId: 'ctr-2', category: 'Winter Coats', onlyAvailable: true, nextToken: page1.nextToken },
    { centreId: 'ctr-1', onlyAvailable: true, nextToken: page1.nextToken },
    { centreId: 'ctr-1', category: 'Winter Coats', onlyAvailable: false, nextToken: page1.nextToken },
    { category: 'Winter Coats', onlyAvailable: true, nextToken: page1.nextToken },
    { nextToken: page1.nextToken },
  ]) {
    await assert.rejects(
      () =>
        donationMod.exports.handler({
          info: { fieldName: 'listOperationalDonations' },
          arguments: mismatchedArgs,
          identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
        }),
      /mismatched pagination nextToken cursor/,
    )
  }

  // 3. Unfiltered inventory view uses bounded byCategory GSI fan-out across categories (no ScanCommand)
  const fanoutIndices = []
  const fanoutPage = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      assert.equal(cmd.input.IndexName, 'byCategory')
      fanoutIndices.push(cmd.input.ExpressionAttributeValues[':category'])
      if (cmd.input.ExpressionAttributeValues[':category'] === 'Winter Coats') {
        return {
          Items: [
            {
              id: 'don-cat-1',
              donorType: 'Individual',
              category: 'Winter Coats',
              itemLabel: 'Parka',
              quantityTotal: 5,
              quantityAvailable: 5,
              condition: 'New',
              sizeSummary: 'M',
              centreId: 'ctr-1',
              loggedAt: 'Today',
            },
          ],
          LastEvaluatedKey: { id: 'don-cat-1' },
        }
      }
      return { Items: [] }
    },
    () =>
      donationMod.exports.handler({
        info: { fieldName: 'listOperationalDonations' },
        arguments: { onlyAvailable: true, limit: 1 },
        identity: { sub: 'admin-1', claims: { 'cognito:groups': ['Admins'] } },
      }),
  )
  assert.deepEqual(fanoutIndices, ['Winter Coats'])
  assert.equal(fanoutPage.items.length, 1)
  assert.ok(fanoutPage.nextToken)

  // Activity feed cross-type cursor reuse rejected (#16)
  const typePage = await withMockDdb(
    async (cmd) => {
      assert.ok(cmd instanceof QueryCommand)
      assert.equal(cmd.input.IndexName, 'byType')
      return {
        Items: [
          {
            id: 'act-1',
            type: 'donation',
            title: 'T',
            detail: 'D',
            timestampLabel: 'Now',
            createdAt: '2026-12-18T00:00:00Z',
          },
        ],
        LastEvaluatedKey: { id: 'act-1' },
      }
    },
    () =>
      feedMod.exports.handler({
        info: { fieldName: 'listActivityFeed' },
        arguments: { type: 'donation', limit: 1 },
        identity: { sub: 'donor-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
  )
  assert.ok(typePage.nextToken)
  await assert.rejects(
    () =>
      feedMod.exports.handler({
        info: { fieldName: 'listActivityFeed' },
        arguments: { type: 'delivery', nextToken: typePage.nextToken },
        identity: { sub: 'donor-1', claims: { 'cognito:groups': ['Donors'] } },
      }),
    /mismatched pagination nextToken cursor/,
  )
})

test('generateAllocationRecommendations queries GSIs without ScanCommand and honors coordinator shelterId filtering', async () => {
  const indexesQueried = []
  const recs = await withMockDdb(
    async (cmd) => {
      if (cmd instanceof QueryCommand) {
        indexesQueried.push(`${cmd.input.TableName}:${cmd.input.IndexName}`)
        if (cmd.input.TableName === 'ShelterTable') {
          assert.equal(cmd.input.IndexName, 'byCoordinator')
          return {
            Items: [
              { id: 'shl-own-1', name: 'Own One', district: 'Northgate', overnightTempC: -5, coordinatorUserId: 'coord-1' },
              { id: 'shl-own-2', name: 'Own Two', district: 'Eastwood', overnightTempC: -2, coordinatorUserId: 'coord-1' },
            ],
          }
        }
        if (cmd.input.TableName === 'ShelterRequestTable') {
          assert.equal(cmd.input.ExpressionAttributeValues[':shelterId'], 'shl-own-2')
          return {
            Items: [
              {
                id: 'req-2',
                shelterId: 'shl-own-2',
                category: 'Winter Coats',
                quantityRequested: 30,
                quantityFulfilled: 5,
                urgency: 'critical',
              },
            ],
          }
        }
        if (cmd.input.TableName === 'AllocationTable') {
          return { Items: [{ id: 'rec-req-2-don-1', status: 'suggested' }] }
        }
        if (cmd.input.TableName === 'DonationTable') {
          assert.equal(cmd.input.IndexName, 'byCategory')
          assert.ok(!cmd.input.ProjectionExpression.includes('donorName'))
          assert.ok(!cmd.input.ProjectionExpression.includes('donorUserId'))
          return {
            Items: [
              { id: 'don-1', centreId: 'ctr-1', category: 'Winter Coats', quantityAvailable: 25 },
            ],
          }
        }
      }
      if (cmd instanceof GetCommand && cmd.input.TableName === 'CollectionCentreTable') {
        return { Item: { id: 'ctr-1', name: 'Hub A', district: 'Eastwood' } }
      }
      throw new Error(`Unexpected command ${cmd.constructor.name} on ${cmd.input?.TableName}`)
    },
    () =>
      allocMod.exports.handler({
        info: { fieldName: 'generateAllocationRecommendations' },
        arguments: { shelterId: 'shl-own-2' },
        identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
      }),
  )

  assert.equal(recs.length, 1)
  assert.equal(recs[0].shelterId, 'shl-own-2')
  assert.ok(indexesQueried.includes('ShelterTable:byCoordinator'))
  assert.ok(indexesQueried.includes('ShelterRequestTable:byShelter'))
  assert.ok(indexesQueried.includes('DonationTable:byCategory'))

  // Coordinator passing another coordinator's shelterId must be rejected cleanly
  await withMockDdb(
    async (cmd) => {
      if (cmd instanceof QueryCommand && cmd.input.TableName === 'ShelterTable') {
        return {
          Items: [
            { id: 'shl-own-1', name: 'Own One', district: 'Northgate', overnightTempC: -5, coordinatorUserId: 'coord-1' },
          ],
        }
      }
      throw new Error(`Unexpected command: ${cmd.constructor.name}`)
    },
    () =>
      assert.rejects(
        () =>
          allocMod.exports.handler({
            info: { fieldName: 'generateAllocationRecommendations' },
            arguments: { shelterId: 'shl-other' },
            identity: { sub: 'coord-1', claims: { 'cognito:groups': ['ShelterCoordinators'] } },
          }),
        /only view allocation recommendations for their assigned shelters/,
      ),
  )
})
