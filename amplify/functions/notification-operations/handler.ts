import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb'
import {
  encodeBoundCursor,
  parseBoundCursor,
  type BoundCursorScope,
} from '../shared/ddb.js'
import {
  requireNonEmptyText,
  requirePositiveInteger,
} from '../shared/domainValidation.js'
import {
  getCallerGroups,
  getRequiredEnv,
  normalizeStoredSub,
  requireCallerSub,
  resolveAppSyncFieldName,
  type AppSyncIdentity,
} from '../shared/identity.js'
import { buildNotificationItem, type NotificationRecord } from '../shared/notifications.js'

interface AppSyncEvent<TArgs> {
  info?: { fieldName?: string }
  fieldName?: string
  arguments?: TArgs
  identity?: AppSyncIdentity
}

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}))
const ALL_GROUPS = ['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers'] as const

function requireAuthenticatedGroup(identity?: AppSyncIdentity): string[] {
  const groups = getCallerGroups(identity)
  if (!groups.some((group) => (ALL_GROUPS as readonly string[]).includes(group))) {
    throw new Error('Unauthorized: Authenticated WarmthGrid role group is required.')
  }
  return groups
}

function projectNotification(item: NotificationRecord) {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    message: item.message,
    linkPath: item.linkPath ?? null,
    isRead: Boolean(item.isRead),
    readAt: (item as unknown as { readAt?: string }).readAt ?? null,
    emailStatus: item.emailStatus ?? 'not_applicable',
    createdAt: item.createdAt,
  }
}

async function countUnread(tableName: string, recipientSub: string): Promise<number> {
  let count = 0
  let eks: Record<string, unknown> | undefined
  do {
    const res = await ddb.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'byRecipient',
        KeyConditionExpression: 'recipientUserId = :sub',
        FilterExpression: 'isRead = :falseVal',
        ExpressionAttributeValues: { ':sub': recipientSub, ':falseVal': false },
        ProjectionExpression: 'id',
        ExclusiveStartKey: eks,
      }),
    )
    count += (res.Items ?? []).length
    eks = res.LastEvaluatedKey as Record<string, unknown> | undefined
  } while (eks)
  return count
}

async function handleListMyNotifications(
  args: { limit?: number | null; nextToken?: string | null },
  identity?: AppSyncIdentity,
) {
  requireAuthenticatedGroup(identity)
  const callerSub = requireCallerSub(identity)
  const tableName = getRequiredEnv('NOTIFICATION_TABLE_NAME')
  const limit = args.limit != null ? requirePositiveInteger(args.limit, 'limit', 100) : 30
  const scope: BoundCursorScope = {
    operation: 'listMyNotifications',
    indexName: 'byRecipient',
    partitionKey: 'recipientUserId',
    partitionValue: callerSub,
  }
  const cursor = parseBoundCursor(args.nextToken, scope)

  const [page, unreadCount] = await Promise.all([
    ddb.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'byRecipient',
        KeyConditionExpression: 'recipientUserId = :sub',
        ExpressionAttributeValues: { ':sub': callerSub },
        ScanIndexForward: false,
        Limit: limit,
        ExclusiveStartKey: cursor?.eks,
      }),
    ),
    countUnread(tableName, callerSub),
  ])

  return {
    items: ((page.Items ?? []) as NotificationRecord[]).map(projectNotification),
    unreadCount,
    nextToken: encodeBoundCursor(scope, page.LastEvaluatedKey as Record<string, unknown> | undefined),
  }
}

async function handleMarkNotificationRead(
  args: { notificationId: string },
  identity?: AppSyncIdentity,
) {
  requireAuthenticatedGroup(identity)
  const callerSub = requireCallerSub(identity)
  const tableName = getRequiredEnv('NOTIFICATION_TABLE_NAME')
  const notificationId = requireNonEmptyText(args.notificationId, 'notificationId', 120)
  const nowIso = new Date().toISOString()

  try {
    const res = await ddb.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { id: notificationId },
        UpdateExpression: 'SET isRead = :trueVal, readAt = :now, updatedAt = :now',
        ConditionExpression: 'attribute_exists(id) AND recipientUserId = :sub',
        ExpressionAttributeValues: {
          ':trueVal': true,
          ':now': nowIso,
          ':sub': callerSub,
        },
        ReturnValues: 'ALL_NEW',
      }),
    )
    const updated = res.Attributes as NotificationRecord | undefined
    if (!updated) {
      throw new Error('Unauthorized: Notification was not found or access is denied.')
    }
    return projectNotification(updated)
  } catch (err) {
    if (err instanceof Error && err.name === 'ConditionalCheckFailedException') {
      throw new Error('Unauthorized: Notification was not found or does not belong to your account.', { cause: err })
    }
    throw err
  }
}

async function handleMarkAllNotificationsRead(identity?: AppSyncIdentity) {
  requireAuthenticatedGroup(identity)
  const callerSub = requireCallerSub(identity)
  const tableName = getRequiredEnv('NOTIFICATION_TABLE_NAME')
  const nowIso = new Date().toISOString()

  let updatedCount = 0
  let eks: Record<string, unknown> | undefined
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'byRecipient',
        KeyConditionExpression: 'recipientUserId = :sub',
        FilterExpression: 'isRead = :falseVal',
        ExpressionAttributeValues: { ':sub': callerSub, ':falseVal': false },
        ProjectionExpression: 'id',
        ExclusiveStartKey: eks,
      }),
    )
    for (const row of page.Items ?? []) {
      const id = typeof row.id === 'string' ? row.id : undefined
      if (!id) continue
      try {
        await ddb.send(
          new UpdateCommand({
            TableName: tableName,
            Key: { id },
            UpdateExpression: 'SET isRead = :trueVal, readAt = :now, updatedAt = :now',
            ConditionExpression: 'attribute_exists(id) AND recipientUserId = :sub AND isRead = :falseVal',
            ExpressionAttributeValues: {
              ':trueVal': true,
              ':falseVal': false,
              ':now': nowIso,
              ':sub': callerSub,
            },
          }),
        )
        updatedCount += 1
      } catch (err) {
        if (!(err instanceof Error && err.name === 'ConditionalCheckFailedException')) {
          throw err
        }
      }
    }
    eks = page.LastEvaluatedKey as Record<string, unknown> | undefined
  } while (eks)

  return {
    success: true,
    updatedCount,
    unreadCount: 0,
  }
}

async function handleAdminCreateAnnouncement(
  args: { recipientUserId: string; title: string; message: string; linkPath?: string | null },
  identity?: AppSyncIdentity,
) {
  const groups = getCallerGroups(identity)
  if (!groups.includes('Admins')) {
    throw new Error('Unauthorized: Only Admins can send announcements.')
  }
  requireCallerSub(identity)
  const recipientUserId = normalizeStoredSub(args.recipientUserId)
  if (!recipientUserId) {
    throw new Error('A valid recipient Cognito sub is required.')
  }
  const tableName = getRequiredEnv('NOTIFICATION_TABLE_NAME')
  const item = buildNotificationItem({
    recipientUserId,
    type: 'admin_announcement',
    title: requireNonEmptyText(args.title, 'title', 140),
    message: requireNonEmptyText(args.message, 'message', 600),
    linkPath: args.linkPath ?? undefined,
    emailStatus: 'not_applicable',
  })
  await ddb.send(
    new PutCommand({
      TableName: tableName,
      Item: item,
      ConditionExpression: 'attribute_not_exists(id)',
    }),
  )
  return projectNotification(item)
}

export const handler = async (event: AppSyncEvent<Record<string, unknown>>) => {
  const fieldName = resolveAppSyncFieldName(event)
  if (!fieldName) {
    throw new Error('Invalid AppSync event: resolver fieldName is missing.')
  }
  const args = event?.arguments ?? {}

  switch (fieldName) {
    case 'listMyNotifications':
      return handleListMyNotifications(
        args as Parameters<typeof handleListMyNotifications>[0],
        event.identity,
      )
    case 'markNotificationRead':
      return handleMarkNotificationRead(
        args as Parameters<typeof handleMarkNotificationRead>[0],
        event.identity,
      )
    case 'markAllNotificationsRead':
      return handleMarkAllNotificationsRead(event.identity)
    case 'adminCreateAnnouncement':
      return handleAdminCreateAnnouncement(
        args as Parameters<typeof handleAdminCreateAnnouncement>[0],
        event.identity,
      )
    default:
      throw new Error(`Unsupported operation: ${fieldName}`)
  }
}
