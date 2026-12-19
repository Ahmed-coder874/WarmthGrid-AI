import { randomUUID } from 'node:crypto'
import { normalizeStoredSub } from './identity.js'

export type AuditActivityType =
  | 'donation'
  | 'request'
  | 'allocation'
  | 'delivery'

export interface ActivityLogInput {
  type: AuditActivityType
  title: string
  detail: string
  actorUserId: string
  relatedEntityId?: string
  timestampLabel?: string
  nowIso: string
}

export interface ActivityLogRecord {
  id: string
  __typename: 'ActivityLog'
  type: AuditActivityType
  title: string
  detail: string
  actorUserId: string
  relatedEntityId?: string
  timestampLabel: string
  feedScope: 'GLOBAL'
  createdAt: string
  updatedAt: string
}

/**
 * Builds an immutable DynamoDB ActivityLog item requiring a valid bare Cognito sub actorUserId.
 */
export function buildActivityLogItem(
  input: ActivityLogInput,
): ActivityLogRecord {
  const actorSub = normalizeStoredSub(input.actorUserId)
  if (!actorSub) {
    throw new Error(
      'Audit integrity error: ActivityLog requires a valid caller Cognito sub.',
    )
  }

  const title = input.title.trim()
  const detail = input.detail.trim()
  if (!title || !detail) {
    throw new Error(
      'Audit integrity error: ActivityLog requires non-empty title and detail.',
    )
  }

  const relatedEntityId = input.relatedEntityId?.trim() || undefined

  return {
    id: `act-${randomUUID()}`,
    __typename: 'ActivityLog',
    type: input.type,
    title,
    detail,
    actorUserId: actorSub,
    ...(relatedEntityId ? { relatedEntityId } : {}),
    timestampLabel: input.timestampLabel?.trim() || 'Just now',
    feedScope: 'GLOBAL',
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
  }
}
