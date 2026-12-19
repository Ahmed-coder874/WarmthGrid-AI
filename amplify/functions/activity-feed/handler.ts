import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb'
import type { AuditActivityType } from '../shared/auditLog.js'
import {
  encodeBoundCursor,
  parseBoundCursor,
  type BoundCursorScope,
} from '../shared/ddb.js'
import { requirePositiveInteger } from '../shared/domainValidation.js'
import {
  getCallerGroups,
  getRequiredEnv,
  requireCallerSub,
  resolveAppSyncFieldName,
  type AppSyncIdentity,
} from '../shared/identity.js'

interface ListActivityFeedArgs {
  type?: AuditActivityType | null
  limit?: number | null
  nextToken?: string | null
}

interface AppSyncEvent<TArgs> {
  info?: { fieldName?: string }
  fieldName?: string
  arguments: TArgs
  identity?: AppSyncIdentity
}

interface ActivityDbItem {
  id: string
  type: AuditActivityType
  title: string
  detail: string
  timestampLabel: string
  createdAt?: string
}

const ALLOWED_GROUPS = new Set([
  'Admins',
  'Donors',
  'ShelterCoordinators',
  'Volunteers',
])

const VALID_TYPES = new Set<AuditActivityType>([
  'donation',
  'request',
  'allocation',
  'delivery',
])

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}))

async function handleListActivityFeed(
  args: ListActivityFeedArgs,
  identity?: AppSyncIdentity,
) {
  const groups = getCallerGroups(identity)
  if (!groups.some((g) => ALLOWED_GROUPS.has(g))) {
    throw new Error(
      'Unauthorized: Caller must belong to a valid WarmthGrid role group.',
    )
  }

  requireCallerSub(identity)
  const activityTable = getRequiredEnv('ACTIVITY_LOG_TABLE_NAME')

  const limit =
    args.limit != null
      ? requirePositiveInteger(args.limit, 'limit', 100)
      : 50

  if (args.type != null && !VALID_TYPES.has(args.type)) {
    throw new Error(`Invalid activity type: ${String(args.type)}`)
  }

  const scope: BoundCursorScope =
    args.type != null
      ? {
          operation: 'listActivityFeed',
          indexName: 'byType',
          partitionKey: 'type',
          partitionValue: args.type,
        }
      : {
          operation: 'listActivityFeed',
          indexName: 'byFeedChronological',
          partitionKey: 'feedScope',
          partitionValue: 'GLOBAL',
        }

  const parsedCursor = parseBoundCursor(args.nextToken, scope)
  const exclusiveStartKey = parsedCursor?.eks

  const queryRes = await ddb.send(
    new QueryCommand(
      args.type != null
        ? {
            TableName: activityTable,
            IndexName: 'byType',
            KeyConditionExpression: '#type = :activityType',
            ExpressionAttributeNames: { '#type': 'type' },
            ExpressionAttributeValues: { ':activityType': args.type },
            ProjectionExpression: 'id, #type, title, detail, timestampLabel, createdAt',
            ScanIndexForward: false,
            Limit: limit,
            ExclusiveStartKey: exclusiveStartKey,
          }
        : {
            TableName: activityTable,
            IndexName: 'byFeedChronological',
            KeyConditionExpression: 'feedScope = :feedScope',
            ExpressionAttributeNames: { '#type': 'type' },
            ExpressionAttributeValues: { ':feedScope': 'GLOBAL' },
            ProjectionExpression: 'id, #type, title, detail, timestampLabel, createdAt',
            ScanIndexForward: false,
            Limit: limit,
            ExclusiveStartKey: exclusiveStartKey,
          },
    ),
  )

  const rawItems = (queryRes.Items ?? []) as ActivityDbItem[]
  const lastKey = queryRes.LastEvaluatedKey as Record<string, unknown> | undefined

  // Strictly project non-sensitive feed fields, never actorUserId or relatedEntityId.
  return {
    items: rawItems.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      detail: item.detail,
      timestampLabel: item.timestampLabel,
      createdAt: item.createdAt ?? null,
    })),
    nextToken: encodeBoundCursor(scope, lastKey),
  }
}

export const handler = async (event: AppSyncEvent<ListActivityFeedArgs>) => {
  // This Lambda is bound only to listActivityFeed. AppSync may supply
  // info.fieldName or top-level fieldName; treating missing metadata as optional
  // avoids a TypeError while still rejecting any different explicit field.
  const fieldName = resolveAppSyncFieldName(event)
  if (fieldName && fieldName !== 'listActivityFeed') {
    throw new Error(`Unsupported operation: ${fieldName}`)
  }

  if (!event?.arguments) {
    throw new Error('Invalid AppSync event: listActivityFeed arguments are missing.')
  }

  return handleListActivityFeed(event.arguments, event.identity)
}
