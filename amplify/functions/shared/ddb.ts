import {
  DynamoDBDocumentClient,
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type QueryCommandInput,
  type TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb'
import { normalizeStoredSub } from './identity.js'

export type TransactItem = NonNullable<
  TransactWriteCommandInput['TransactItems']
>[number]

export interface UserProfileRecord {
  id: string
  ownerId: string
  role: string
  isActive: boolean
}

export async function queryAll<T>(
  ddb: DynamoDBDocumentClient,
  input: Omit<QueryCommandInput, 'ExclusiveStartKey'>,
): Promise<T[]> {
  const items: T[] = []
  let lastKey: Record<string, unknown> | undefined
  do {
    const res = await ddb.send(
      new QueryCommand({
        ...input,
        ExclusiveStartKey: lastKey,
      }),
    )
    if (res.Items) {
      items.push(...(res.Items as T[]))
    }
    lastKey = res.LastEvaluatedKey as Record<string, unknown> | undefined
  } while (lastKey)
  return items
}

/**
 * Executes DynamoDB TransactWriteCommand batches safely under the transaction item limit.
 */
export async function executeTransactChunks(
  ddb: DynamoDBDocumentClient,
  items: TransactItem[],
  chunkSize = 25,
  conflictMessage = 'Concurrent modification prevented completing the transaction. Refresh and try again.',
): Promise<void> {
  if (chunkSize < 1 || chunkSize > 100) {
    throw new Error(`Invalid DynamoDB transaction chunkSize: ${chunkSize}`)
  }

  try {
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize)
      await ddb.send(
        new TransactWriteCommand({
          TransactItems: chunk,
        }),
      )
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === 'TransactionCanceledException'
    ) {
      throw new Error(conflictMessage, { cause: error })
    }
    throw error
  }
}

const MAX_CURSOR_LENGTH = 2048

export interface BoundCursorScope {
  readonly operation: string
  readonly indexName: string
  readonly partitionKey: string
  readonly partitionValue?: string | null
  readonly onlyAvailable?: boolean
}

export interface BoundCursorPayload {
  readonly v: 1
  readonly scope: BoundCursorScope
  readonly eks?: Record<string, unknown>
  readonly categoryIdx?: number
}

function isPlainScalarMap(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const entries = Object.entries(value)
  if (entries.length === 0) {
    return false
  }
  for (const [k, v] of entries) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
      return false
    }
    const t = typeof v
    if (t !== 'string' && t !== 'number' && t !== 'boolean') {
      return false
    }
  }
  return true
}

function scopesMatch(a: BoundCursorScope, b: BoundCursorScope): boolean {
  return (
    a.operation === b.operation &&
    a.indexName === b.indexName &&
    a.partitionKey === b.partitionKey &&
    (a.partitionValue ?? null) === (b.partitionValue ?? null) &&
    Boolean(a.onlyAvailable) === Boolean(b.onlyAvailable)
  )
}

export function encodeBoundCursor(
  scope: BoundCursorScope,
  eks?: Record<string, unknown>,
  categoryIdx?: number,
): string | null {
  if (!eks && categoryIdx == null) {
    return null
  }
  const payload: BoundCursorPayload = {
    v: 1,
    scope: {
      operation: scope.operation,
      indexName: scope.indexName,
      partitionKey: scope.partitionKey,
      partitionValue: scope.partitionValue ?? null,
      onlyAvailable: Boolean(scope.onlyAvailable),
    },
    ...(eks ? { eks } : {}),
    ...(categoryIdx != null ? { categoryIdx } : {}),
  }
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
}

export function parseBoundCursor(
  token: string | null | undefined,
  expectedScope: BoundCursorScope,
  options?: { allowCategoryIdx?: boolean; maxCategoryIdx?: number },
): { eks?: Record<string, unknown>; categoryIdx?: number } | undefined {
  const trimmed = token?.trim()
  if (!trimmed) return undefined
  if (trimmed.length > MAX_CURSOR_LENGTH) {
    throw new Error('Invalid nextToken pagination cursor.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(
      Buffer.from(trimmed, 'base64url').toString('utf8'),
    ) as unknown
  } catch {
    throw new Error('Invalid nextToken pagination cursor.')
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Invalid nextToken pagination cursor.')
  }

  const candidate = parsed as Partial<BoundCursorPayload>
  if (
    candidate.v !== 1 ||
    !candidate.scope ||
    typeof candidate.scope !== 'object' ||
    Array.isArray(candidate.scope) ||
    !scopesMatch(candidate.scope, expectedScope)
  ) {
    throw new Error(
      'Invalid or mismatched pagination nextToken cursor for this query scope.',
    )
  }

  if (candidate.eks !== undefined && !isPlainScalarMap(candidate.eks)) {
    throw new Error('Invalid nextToken pagination key structure.')
  }

  if (options?.allowCategoryIdx) {
    if (
      typeof candidate.categoryIdx !== 'number' ||
      !Number.isInteger(candidate.categoryIdx) ||
      candidate.categoryIdx < 0 ||
      (options.maxCategoryIdx != null &&
        candidate.categoryIdx > options.maxCategoryIdx)
    ) {
      throw new Error('Invalid nextToken category cursor.')
    }
  } else if (
    candidate.categoryIdx !== undefined ||
    candidate.eks === undefined
  ) {
    throw new Error('Invalid nextToken pagination cursor.')
  }

  return {
    eks: candidate.eks,
    categoryIdx: candidate.categoryIdx,
  }
}

/**
 * Resolves a User profile by Cognito sub across primary key or byRole index fallback.
 */
export async function findUserProfileBySub(
  ddb: DynamoDBDocumentClient,
  userTable: string,
  userSub: string,
  roleHint?: string,
): Promise<UserProfileRecord | undefined> {
  const direct = await ddb.send(
    new GetCommand({
      TableName: userTable,
      Key: { id: userSub },
    }),
  )
  const directItem = direct.Item as UserProfileRecord | undefined
  if (directItem) {
    return directItem
  }

  if (!roleHint) {
    return undefined
  }

  const matches = await queryAll<UserProfileRecord>(ddb, {
    TableName: userTable,
    IndexName: 'byRole',
    KeyConditionExpression: '#role = :roleVal',
    FilterExpression: 'ownerId = :ownerSub',
    ExpressionAttributeNames: { '#role': 'role' },
    ExpressionAttributeValues: {
      ':roleVal': roleHint,
      ':ownerSub': userSub,
    },
  })
  const matched = matches[0]
  if (matched && normalizeStoredSub(matched.ownerId) === userSub) {
    return matched
  }
  return undefined
}

/**
 * Validates that a User profile exists, is active, has the expected role, and matches the target Cognito sub.
 */
export async function requireActiveUserWithRole(
  ddb: DynamoDBDocumentClient,
  userTable: string,
  userSub: string,
  expectedRole: string,
  fieldLabel: string,
): Promise<UserProfileRecord> {
  const user = await findUserProfileBySub(ddb, userTable, userSub, expectedRole)

  if (!user) {
    throw new Error(
      `Invalid ${fieldLabel}: matching User profile was not found.`,
    )
  }
  if (!user.isActive) {
    throw new Error(`Invalid ${fieldLabel}: target account is inactive.`)
  }
  if (user.role !== expectedRole) {
    throw new Error(
      `Invalid ${fieldLabel}: user role must be ${expectedRole} (found ${user.role}).`,
    )
  }
  if (normalizeStoredSub(user.ownerId) !== userSub) {
    throw new Error(
      `Invalid ${fieldLabel}: user ownerId does not match target Cognito sub.`,
    )
  }
  return user
}

/**
 * Builds a DynamoDB ConditionExpression + values matching an optional Cognito sub attribute or unset/null state.
 */
export function buildSubMatchCondition(
  fieldName: string,
  expectedSub: string | undefined,
  suffix = '',
): { condition: string; values: Record<string, unknown> } {
  if (expectedSub) {
    return {
      condition: `attribute_exists(id) AND ${fieldName} = :expectedSub${suffix}`,
      values: { [`:expectedSub${suffix}`]: expectedSub },
    }
  }
  return {
    condition: `attribute_exists(id) AND (attribute_not_exists(${fieldName}) OR attribute_type(${fieldName}, :nullType${suffix}) OR ${fieldName} = :empty${suffix})`,
    values: {
      [`:nullType${suffix}`]: 'NULL',
      [`:empty${suffix}`]: '',
    },
  }
}

export function readOwnershipVersion(raw: unknown): number {
  if (raw === undefined || raw === null) {
    return 0
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    throw new Error('Corrupt Shelter ownershipVersion value.')
  }
  return raw
}

export function assertShelterNotReassigning(shelter: {
  reassignmentInProgress?: boolean | null
}): void {
  if (shelter.reassignmentInProgress === true) {
    throw new Error(
      'Shelter coordinator reassignment is currently in progress. Wait for reassignment to finish and retry.',
    )
  }
}

/**
 * Builds a DynamoDB ConditionCheck item verifying Shelter coordinator identity, unlocked state, and ownershipVersion.
 */
export function buildShelterOwnershipFencingCheck(
  shelterTable: string,
  shelterId: string,
  expectedCoordSub: string | undefined,
  expectedOwnershipVersion: number,
): TransactItem {
  const { condition: coordCondition, values } = buildSubMatchCondition(
    'coordinatorUserId',
    expectedCoordSub,
    'Anchor',
  )
  values[':nullLock'] = 'NULL'
  values[':falseLock'] = false
  values[':expectedVer'] = expectedOwnershipVersion

  const versionCondition =
    expectedOwnershipVersion === 0
      ? '(ownershipVersion = :expectedVer OR attribute_not_exists(ownershipVersion) OR attribute_type(ownershipVersion, :nullVer))'
      : 'ownershipVersion = :expectedVer'

  if (expectedOwnershipVersion === 0) {
    values[':nullVer'] = 'NULL'
  }

  return {
    ConditionCheck: {
      TableName: shelterTable,
      Key: { id: shelterId },
      ConditionExpression: `${coordCondition} AND (attribute_not_exists(reassignmentInProgress) OR attribute_type(reassignmentInProgress, :nullLock) OR reassignmentInProgress = :falseLock) AND ${versionCondition}`,
      ExpressionAttributeValues: values,
    },
  }
}
