import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test, { after, before } from 'node:test'
import {
  loadTsModule,
  synthesizeDataConstruct,
  withMockDdb,
} from './helpers/testHarness.mjs'

const source = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const DONOR_ID = {
  sub: '4193ad7a-f001-70a0-ba29-465e4fdbcc3a',
  username: 'donor-regression-user',
  claims: {
    sub: '4193ad7a-f001-70a0-ba29-465e4fdbcc3a',
    'cognito:groups': ['Donors'],
    email: 'donor@example.org',
  },
}

const OTHER_DONOR_ID = {
  sub: '99999999-9999-4999-8999-999999999999',
  username: 'other-donor-user',
  claims: {
    sub: '99999999-9999-4999-8999-999999999999',
    'cognito:groups': ['Donors'],
    email: 'other@example.org',
  },
}

const NO_GROUP_ID = {
  sub: '77777777-7777-4777-8777-777777777777',
  username: 'ungrouped-user',
  claims: {
    sub: '77777777-7777-4777-8777-777777777777',
    'cognito:groups': [],
  },
}

function withEnv(vars, fn) {
  const previous = {}
  for (const [k, v] of Object.entries(vars)) {
    previous[k] = process.env[k]
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of Object.entries(previous)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    })
}

function extractSelectionSet(apiSource, constName) {
  const match = apiSource.match(
    new RegExp(`const ${constName} = \\[([\\s\\S]*?)\\] as const`),
  )
  assert.ok(match, `Expected ${constName} selectionSet constant in src/lib/api.ts`)
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
}

function extractTypeBlock(sdl, typeName) {
  const match = sdl.match(new RegExp(`type ${typeName}[\\s\\S]*?\\n\\}`))
  assert.ok(match, `Expected GraphQL type ${typeName}`)
  return match[0]
}

function extractFieldBlock(typeBlock, fieldName) {
  const lines = typeBlock.split(/\r?\n/)
  const start = lines.findIndex((entry) =>
    entry.trim().startsWith(`${fieldName}:`),
  )
  assert.ok(start !== -1, `Expected field ${fieldName} on GraphQL type`)
  const collected = [lines[start]]
  for (let idx = start + 1; idx < lines.length; idx += 1) {
    if (collected.join('\n').includes('])')) break
    if (/^\s+[a-zA-Z_][a-zA-Z0-9_]*:/.test(lines[idx])) break
    collected.push(lines[idx])
  }
  return collected.join('\n')
}

let synth

before(async () => {
  synth = await synthesizeDataConstruct()
})

after(() => {
  synth?.cleanup()
})

test('1. Donor listOperationalCentres and all list helpers exclude Admin-only and cross-owner fields', () => {
  const apiSource = source('src/lib/api.ts')

  const centreFields = extractSelectionSet(
    apiSource,
    'COLLECTION_CENTRE_SELECTION_SET',
  )
  assert.deepEqual(centreFields, [
    'id',
    'name',
    'district',
    'address',
    'capacityUsed',
    'capacityMax',
    'operatingHours',
    'leadName',
    'status',
  ])
  assert.ok(!centreFields.includes('adminUserId'))
  assert.match(
    apiSource,
    /CollectionCentre\.list\(\{\s*limit: 100,\s*nextToken,\s*selectionSet: COLLECTION_CENTRE_SELECTION_SET,/,
  )

  const shelterFields = extractSelectionSet(apiSource, 'SHELTER_SELECTION_SET')
  for (const adminOnly of [
    'reassignmentTargetCoordinatorUserId',
    'reassignmentLockToken',
    'reassignmentStartedAt',
    'reassignmentActorUserId',
    'reassignmentFailedAt',
    'reassignmentFailureReason',
  ]) {
    assert.ok(!shelterFields.includes(adminOnly), `Shelter selectionSet must omit ${adminOnly}`)
  }

  const requestFields = extractSelectionSet(
    apiSource,
    'SHELTER_REQUEST_SELECTION_SET',
  )
  assert.ok(!requestFields.includes('createdByUserId'))

  const allocationFields = extractSelectionSet(apiSource, 'ALLOCATION_SELECTION_SET')
  assert.ok(!allocationFields.includes('approvedByUserId'))

  const deliveryFields = extractSelectionSet(apiSource, 'DELIVERY_SELECTION_SET')
  assert.ok(!deliveryFields.includes('assignedVolunteerUserId'))
  assert.ok(!deliveryFields.includes('shelterCoordinatorUserId'))

  const centreType = extractTypeBlock(synth.sdl, 'CollectionCentre')
  assert.match(
    centreType,
    /operations: \[read\], groups: \["Donors", "ShelterCoordinators", "Volunteers"\]/,
  )
  const adminUserIdBlock = extractFieldBlock(centreType, 'adminUserId')
  assert.match(adminUserIdBlock, /groups: \["Admins"\]/)
  assert.doesNotMatch(adminUserIdBlock, /"Donors"/)
  assert.doesNotMatch(adminUserIdBlock, /"ShelterCoordinators"/)
  assert.doesNotMatch(adminUserIdBlock, /"Volunteers"/)

  // OperationalDonationInventory must not let a centres error suppress donation records.
  const inventorySource = source(
    'src/components/donations/OperationalDonationInventory.tsx',
  )
  assert.match(inventorySource, /Promise\.allSettled\(\[\s*listOperationalCentres\(\),/)
})

test('2. Donor can read only own Donation records via ownerDefinedIn(donorUserId) and safe selectionSet', () => {
  const apiSource = source('src/lib/api.ts')
  const myDonationFields = extractSelectionSet(
    apiSource,
    'MY_DONATION_SELECTION_SET',
  )
  assert.ok(myDonationFields.includes('id'))
  assert.ok(myDonationFields.includes('donorUserId'))
  assert.ok(myDonationFields.includes('donorName'))
  assert.ok(myDonationFields.includes('status'))
  assert.ok(myDonationFields.includes('unit'))
  assert.ok(myDonationFields.includes('dropoffDetails'))
  assert.ok(!myDonationFields.includes('centre'))
  assert.ok(!myDonationFields.includes('allocations'))

  assert.match(
    apiSource,
    /Donation\.list\(\{\s*limit: 100,\s*nextToken,\s*selectionSet: MY_DONATION_SELECTION_SET,/,
  )

  const donationType = extractTypeBlock(synth.sdl, 'Donation')
  assert.match(
    donationType,
    /allow: owner, operations: \[read\], ownerField: "donorUserId", identityClaim: "sub"/,
  )
  assert.doesNotMatch(
    donationType,
    /groups: \[[^\]]*"Donors"[^\]]*\]/,
    'Donors must never have group-wide read access to all Donation records',
  )
})

test('3. Donor cannot cancel or register donations for another Donor', async () => {
  const mod = await loadTsModule('amplify/functions/donation-operations/handler.ts')
  try {
    await withEnv(
      {
        DONATION_TABLE_NAME: 'DonationTable',
        COLLECTION_CENTRE_TABLE_NAME: 'CentreTable',
        ACTIVITY_LOG_TABLE_NAME: 'ActivityTable',
        USER_TABLE_NAME: 'UserTable',
      },
      async () => {
        await withMockDdb(
          (cmd) => {
            if (
              cmd.constructor.name === 'GetCommand' &&
              cmd.input.TableName === 'DonationTable'
            ) {
              return {
                Item: {
                  id: 'don-other',
                  donorUserId: OTHER_DONOR_ID.sub,
                  donorName: 'Other Donor',
                  donorType: 'Individual',
                  category: 'Winter Coats',
                  itemLabel: 'Parkas',
                  quantityTotal: 5,
                  quantityAvailable: 5,
                  condition: 'New',
                  sizeSummary: 'M',
                  centreId: '80f959ed-adcd-4742-bd4a-5da0bf6662be',
                  loggedAt: '2026-12-19',
                  status: 'available',
                },
              }
            }
            return {}
          },
          async () => {
            await assert.rejects(
              () =>
                mod.exports.handler({
                  fieldName: 'cancelMyDonation',
                  identity: DONOR_ID,
                  arguments: { donationId: 'don-other', reason: 'Attempted cross-donor cancel' },
                }),
              /Unauthorized/i,
            )

            await assert.rejects(
              () =>
                mod.exports.handler({
                  fieldName: 'registerDonation',
                  identity: DONOR_ID,
                  arguments: {
                    donorUserId: OTHER_DONOR_ID.sub,
                    donorName: 'Spoofed Donor',
                    donorType: 'Individual',
                    category: 'Winter Coats',
                    itemLabel: 'Coats',
                    quantityTotal: 2,
                    condition: 'New',
                    sizeSummary: 'Adult L',
                    centreId: '80f959ed-adcd-4742-bd4a-5da0bf6662be',
                  },
                }),
              /Unauthorized/i,
            )
          },
        )
      },
    )
  } finally {
    mod.cleanup()
  }
})

test('4. Donor cannot invoke Admin-only operations or operational donation listing', async () => {
  const donationMod = await loadTsModule(
    'amplify/functions/donation-operations/handler.ts',
  )
  const userMod = await loadTsModule('amplify/functions/user-operations/handler.ts')
  const supportMod = await loadTsModule(
    'amplify/functions/support-operations/handler.ts',
  )
  const notifMod = await loadTsModule(
    'amplify/functions/notification-operations/handler.ts',
  )
  try {
    await withEnv(
      {
        DONATION_TABLE_NAME: 'DonationTable',
        COLLECTION_CENTRE_TABLE_NAME: 'CentreTable',
        ACTIVITY_LOG_TABLE_NAME: 'ActivityTable',
        USER_TABLE_NAME: 'UserTable',
        SUPPORT_TICKET_TABLE_NAME: 'TicketTable',
        SUPPORT_MESSAGE_TABLE_NAME: 'MessageTable',
        NOTIFICATION_TABLE_NAME: 'NotificationTable',
      },
      async () => {
        await withMockDdb(
          () => ({}),
          async () => {
            await assert.rejects(
              () =>
                donationMod.exports.handler({
                  fieldName: 'adminUpdateDonationStatus',
                  identity: DONOR_ID,
                  arguments: { donationId: 'don-1', status: 'inspected' },
                }),
              /Unauthorized|Admin/i,
            )
            await assert.rejects(
              () =>
                donationMod.exports.handler({
                  fieldName: 'listOperationalDonations',
                  identity: DONOR_ID,
                  arguments: {},
                }),
              /Unauthorized/i,
            )
            await assert.rejects(
              () =>
                userMod.exports.handler({
                  fieldName: 'adminListUsers',
                  identity: DONOR_ID,
                  arguments: {},
                }),
              /Unauthorized|Admin/i,
            )
            await assert.rejects(
              () =>
                supportMod.exports.handler({
                  fieldName: 'adminListSupportRequests',
                  identity: DONOR_ID,
                  arguments: {},
                }),
              /Unauthorized|Admin/i,
            )
            await assert.rejects(
              () =>
                notifMod.exports.handler({
                  fieldName: 'adminCreateAnnouncement',
                  identity: DONOR_ID,
                  arguments: {
                    recipientUserId: OTHER_DONOR_ID.sub,
                    title: 'Test',
                    message: 'Should be rejected',
                  },
                }),
              /Unauthorized|Admin/i,
            )
          },
        )
      },
    )
  } finally {
    donationMod.cleanup()
    userMod.cleanup()
    supportMod.cleanup()
    notifMod.cleanup()
  }
})

test('5. Admins retain full CollectionCentre management while non-Admins are read-only', () => {
  const centreType = extractTypeBlock(synth.sdl, 'CollectionCentre')
  assert.match(
    centreType,
    /operations: \[create, read, update, delete\], groups: \["Admins"\]/,
  )
  assert.match(
    centreType,
    /operations: \[read\], groups: \["Donors", "ShelterCoordinators", "Volunteers"\]/,
  )
  assert.doesNotMatch(
    centreType,
    /operations: \[[^\]]*(create|update|delete)[^\]]*\], groups: \[[^\]]*"Donors"/,
  )
  for (const field of ['capacityUsed', 'capacityMax', 'status', 'adminUserId']) {
    const block = extractFieldBlock(centreType, field)
    assert.match(block, /operations: \[create, read, update, delete\], groups: \["Admins"\]/)
  }
})

test('6. Donor can register a donation against an active collection centre atomically', async () => {
  const mod = await loadTsModule('amplify/functions/donation-operations/handler.ts')
  try {
    await withEnv(
      {
        DONATION_TABLE_NAME: 'DonationTable',
        COLLECTION_CENTRE_TABLE_NAME: 'CentreTable',
        ACTIVITY_LOG_TABLE_NAME: 'ActivityTable',
        USER_TABLE_NAME: 'UserTable',
      },
      async () => {
        const centreId = '80f959ed-adcd-4742-bd4a-5da0bf6662be'
        let capturedTx = null
        await withMockDdb(
          (cmd) => {
            if (
              cmd.constructor.name === 'GetCommand' &&
              cmd.input.TableName === 'CentreTable' &&
              cmd.input.Key.id === centreId
            ) {
              return {
                Item: {
                  id: centreId,
                  name: 'WarmthGrid Community Collection Centre',
                  capacityUsed: 0,
                  capacityMax: 100,
                  status: 'open',
                },
              }
            }
            if (cmd.constructor.name === 'TransactWriteCommand') {
              capturedTx = cmd.input.TransactItems
              return {}
            }
            return {}
          },
          async () => {
            const result = await mod.exports.handler({
              fieldName: 'registerDonation',
              identity: DONOR_ID,
              arguments: {
                donorName: 'Regression Donor',
                donorType: 'Individual',
                category: 'Winter Coats',
                itemLabel: 'Insulated Parkas',
                quantityTotal: 12,
                condition: 'New',
                sizeSummary: 'Adult M-XL',
                centreId,
                unit: 'coats',
                dropoffDetails: 'Saturday 10:00 AM drop-off',
              },
            })

            assert.equal(result.success, true)
            assert.equal(result.quantityTotal, 12)
            assert.ok(Array.isArray(capturedTx) && capturedTx.length === 3)

            const donationPut = capturedTx[0].Put.Item
            assert.equal(donationPut.donorUserId, DONOR_ID.sub)
            assert.equal(donationPut.centreId, centreId)
            assert.equal(donationPut.quantityTotal, 12)
            assert.equal(donationPut.quantityAvailable, 12)
            assert.equal(donationPut.status, 'available')
            assert.equal(donationPut.unit, 'coats')
            assert.equal(donationPut.dropoffDetails, 'Saturday 10:00 AM drop-off')

            const centreUpdate = capturedTx[1].Update
            assert.equal(centreUpdate.TableName, 'CentreTable')
            assert.equal(centreUpdate.Key.id, centreId)
            assert.equal(centreUpdate.ExpressionAttributeValues[':nextUsed'], 12)
          },
        )
      },
    )
  } finally {
    mod.cleanup()
  }
})

test('7. Invalid or unauthorized requests and adminUserId filters are rejected safely', async () => {
  const mod = await loadTsModule('amplify/functions/donation-operations/handler.ts')
  try {
    await withEnv(
      {
        DONATION_TABLE_NAME: 'DonationTable',
        COLLECTION_CENTRE_TABLE_NAME: 'CentreTable',
        ACTIVITY_LOG_TABLE_NAME: 'ActivityTable',
        USER_TABLE_NAME: 'UserTable',
      },
      async () => {
        const centreId = '80f959ed-adcd-4742-bd4a-5da0bf6662be'
        await withMockDdb(
          (cmd) => {
            if (
              cmd.constructor.name === 'GetCommand' &&
              cmd.input.TableName === 'CentreTable' &&
              cmd.input.Key.id === centreId
            ) {
              return {
                Item: {
                  id: centreId,
                  name: 'WarmthGrid Community Collection Centre',
                  capacityUsed: 95,
                  capacityMax: 100,
                  status: 'near_capacity',
                },
              }
            }
            return {}
          },
          async () => {
            // Missing Cognito group.
            await assert.rejects(
              () =>
                mod.exports.handler({
                  fieldName: 'registerDonation',
                  identity: NO_GROUP_ID,
                  arguments: {
                    donorName: 'No Group',
                    donorType: 'Individual',
                    category: 'Winter Coats',
                    itemLabel: 'Coats',
                    quantityTotal: 1,
                    condition: 'New',
                    sizeSummary: 'M',
                    centreId,
                  },
                }),
              /Unauthorized/i,
            )

            // Non-existent centre.
            await assert.rejects(
              () =>
                mod.exports.handler({
                  fieldName: 'registerDonation',
                  identity: DONOR_ID,
                  arguments: {
                    donorName: 'Donor',
                    donorType: 'Individual',
                    category: 'Winter Coats',
                    itemLabel: 'Coats',
                    quantityTotal: 1,
                    condition: 'New',
                    sizeSummary: 'M',
                    centreId: 'missing-centre-id',
                  },
                }),
              /not found/i,
            )

            // Zero / negative quantity.
            await assert.rejects(
              () =>
                mod.exports.handler({
                  fieldName: 'registerDonation',
                  identity: DONOR_ID,
                  arguments: {
                    donorName: 'Donor',
                    donorType: 'Individual',
                    category: 'Winter Coats',
                    itemLabel: 'Coats',
                    quantityTotal: 0,
                    condition: 'New',
                    sizeSummary: 'M',
                    centreId,
                  },
                }),
              /positive|integer|greater/i,
            )

            // Exceeds remaining centre capacity.
            await assert.rejects(
              () =>
                mod.exports.handler({
                  fieldName: 'registerDonation',
                  identity: DONOR_ID,
                  arguments: {
                    donorName: 'Donor',
                    donorType: 'Individual',
                    category: 'Winter Coats',
                    itemLabel: 'Coats',
                    quantityTotal: 10,
                    condition: 'New',
                    sizeSummary: 'M',
                    centreId,
                  },
                }),
              /capacity/i,
            )
          },
        )
      },
    )
  } finally {
    mod.cleanup()
  }

  // Synthesized CollectionCentre filter guard continues blocking adminUserId probing.
  const [, centreGuardFn] = synth.findGuardFnLogicalPrefix(
    'CollectionCentreFilterGuardFn',
  )
  const requestVtl = centreGuardFn?.Properties?.RequestMappingTemplate ?? ''
  assert.match(requestVtl, /adminUserId/)
  assert.match(requestVtl, /\$util\.unauthorized\(\)/)
})
