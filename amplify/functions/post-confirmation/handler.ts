import type { PostConfirmationTriggerHandler } from 'aws-lambda'
import {
  AdminAddUserToGroupCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider'
import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb'
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm'
import { normalizeStoredSub } from '../shared/identity.js'

// Hardcoded least-privilege self-signup defaults; never read role/group from client attributes.
const DEFAULT_SELF_SIGNUP_GROUP = 'Donors' as const
const DEFAULT_SELF_SIGNUP_ROLE = 'donor' as const

const cognitoClient = new CognitoIdentityProviderClient({})
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}))
const ssmClient = new SSMClient({})

let cachedUserTableName: string | undefined

function getRequiredEnvVar(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) {
    throw new Error(`Missing required backend environment variable: ${name}`)
  }
  return value
}

async function resolveUserTableName(): Promise<string> {
  const direct = process.env.USER_TABLE_NAME?.trim()
  if (direct) {
    return direct
  }
  if (cachedUserTableName) {
    return cachedUserTableName
  }
  const ssmPath = getRequiredEnvVar('USER_TABLE_NAME_SSM_PATH')
  const res = await ssmClient.send(
    new GetParameterCommand({
      Name: ssmPath,
    }),
  )
  const resolved = res.Parameter?.Value?.trim()
  if (!resolved) {
    throw new Error(`SSM parameter ${ssmPath} did not return a User table name.`)
  }
  cachedUserTableName = resolved
  return resolved
}

async function ensureUserProfile(
  sub: string,
  email: string,
  displayName: string,
): Promise<void> {
  const userTable = await resolveUserTableName()

  const existing = await ddb.send(
    new GetCommand({
      TableName: userTable,
      Key: { id: sub },
    }),
  )
  if (existing.Item) {
    return
  }

  const nowIso = new Date().toISOString()

  try {
    await ddb.send(
      new PutCommand({
        TableName: userTable,
        ConditionExpression: 'attribute_not_exists(id)',
        Item: {
          id: sub,
          __typename: 'User',
          email,
          displayName,
          role: DEFAULT_SELF_SIGNUP_ROLE,
          ownerId: sub,
          isActive: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      }),
    )
    return
  } catch (err) {
    if (
      err instanceof Error &&
      err.name === 'ConditionalCheckFailedException'
    ) {
      // Handle concurrent registration or retry races idempotently if the record now exists.
      const retryLookup = await ddb.send(
        new GetCommand({
          TableName: userTable,
          Key: { id: sub },
        }),
      )
      if (retryLookup.Item) {
        return
      }
    }
    throw err
  }
}

export const handler: PostConfirmationTriggerHandler = async (event) => {
  const attributes = event.request.userAttributes
  const rawSub = attributes.sub?.trim()
  const email = attributes.email?.trim()

  if (!rawSub || !email) {
    throw new Error(
      'Cognito post-confirmation event missing required sub or email attribute.',
    )
  }

  const sub = normalizeStoredSub(rawSub)
  if (!sub) {
    throw new Error(
      'Cognito post-confirmation event has invalid sub attribute.',
    )
  }

  const displayName =
    attributes.name?.trim() || email.split('@')[0] || 'WarmthGrid User'

  await ensureUserProfile(sub, email, displayName)

  // Only assign default Donors group on initial sign-up confirmation, never on password reset.
  if (event.triggerSource === 'PostConfirmation_ConfirmSignUp') {
    const userPoolId = getRequiredEnvVar('AMPLIFY_AUTH_USERPOOL_ID')
    await cognitoClient.send(
      new AdminAddUserToGroupCommand({
        GroupName: DEFAULT_SELF_SIGNUP_GROUP,
        Username: event.userName,
        UserPoolId: userPoolId,
      }),
    )
  }

  return event
}
