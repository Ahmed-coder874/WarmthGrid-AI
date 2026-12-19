import { Arn, Stack } from 'aws-cdk-lib'
import type { ITable } from 'aws-cdk-lib/aws-dynamodb'
import { Grant, Policy, PolicyStatement, type IGrantable } from 'aws-cdk-lib/aws-iam'
import { StringParameter } from 'aws-cdk-lib/aws-ssm'

export interface FunctionTarget {
  addEnvironment: (name: string, value: string) => void
  resources: { lambda: IGrantable }
}

export interface PostConfirmationTarget {
  addEnvironment: (key: string, value: string) => void
  resources: { lambda: { role?: import('aws-cdk-lib/aws-iam').IRole } }
}

export interface TableAccessRule {
  readonly envName: string
  readonly actions: readonly string[]
  readonly indexNames?: readonly string[]
}

export type BackendTableKey =
  | 'User'
  | 'CollectionCentre'
  | 'Donation'
  | 'Shelter'
  | 'ShelterRequest'
  | 'Volunteer'
  | 'Allocation'
  | 'Delivery'
  | 'ActivityLog'
  | 'RoleApplication'
  | 'SupportTicket'
  | 'SupportMessage'
  | 'Notification'

export type BackendFunctionKey =
  | 'allocationEngine'
  | 'dispatchDelivery'
  | 'shelterOperations'
  | 'donationOperations'
  | 'activityFeed'
  | 'roleApplications'
  | 'supportOperations'
  | 'notificationOperations'
  | 'userOperations'

export const LAMBDA_TABLE_PERMISSIONS: Record<
  BackendFunctionKey,
  Partial<Record<BackendTableKey, TableAccessRule>>
> = {
  allocationEngine: {
    CollectionCentre: {
      envName: 'COLLECTION_CENTRE_TABLE_NAME',
      actions: ['dynamodb:GetItem'],
    },
    Donation: {
      envName: 'DONATION_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
      indexNames: ['byCategory'],
    },
    Shelter: {
      envName: 'SHELTER_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:ConditionCheckItem'],
      indexNames: ['byCoordinator'],
    },
    ShelterRequest: {
      envName: 'SHELTER_REQUEST_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
      indexNames: ['byShelter', 'byUrgency'],
    },
    Allocation: {
      envName: 'ALLOCATION_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
      indexNames: ['byShelter', 'byRequest'],
    },
    Delivery: {
      envName: 'DELIVERY_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
  },
  dispatchDelivery: {
    CollectionCentre: {
      envName: 'COLLECTION_CENTRE_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
    },
    Volunteer: {
      envName: 'VOLUNTEER_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
    },
    Delivery: {
      envName: 'DELIVERY_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    Shelter: {
      envName: 'SHELTER_TABLE_NAME',
      actions: ['dynamodb:GetItem'],
    },
  },
  shelterOperations: {
    Shelter: {
      envName: 'SHELTER_TABLE_NAME',
      actions: [
        'dynamodb:GetItem',
        'dynamodb:UpdateItem',
        'dynamodb:ConditionCheckItem',
      ],
    },
    ShelterRequest: {
      envName: 'SHELTER_REQUEST_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem'],
      indexNames: ['byShelter'],
    },
    Allocation: {
      envName: 'ALLOCATION_TABLE_NAME',
      actions: ['dynamodb:UpdateItem'],
      indexNames: ['byShelter'],
    },
    Delivery: {
      envName: 'DELIVERY_TABLE_NAME',
      actions: ['dynamodb:UpdateItem'],
      indexNames: ['byShelter'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    User: {
      envName: 'USER_TABLE_NAME',
      actions: ['dynamodb:GetItem'],
      indexNames: ['byRole'],
    },
  },
  donationOperations: {
    CollectionCentre: {
      envName: 'COLLECTION_CENTRE_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
    },
    Donation: {
      envName: 'DONATION_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem'],
      indexNames: ['byCentre', 'byCategory'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    Notification: {
      envName: 'NOTIFICATION_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    User: {
      envName: 'USER_TABLE_NAME',
      actions: ['dynamodb:GetItem'],
      indexNames: ['byRole'],
    },
  },
  activityFeed: {
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: [],
      indexNames: ['byType', 'byFeedChronological'],
    },
  },
  roleApplications: {
    RoleApplication: {
      envName: 'ROLE_APPLICATION_TABLE_NAME',
      actions: [
        'dynamodb:GetItem',
        'dynamodb:PutItem',
        'dynamodb:UpdateItem',
        'dynamodb:DeleteItem',
        'dynamodb:TransactWriteItems',
      ],
      indexNames: ['byApplicant', 'byAdmin'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem', 'dynamodb:TransactWriteItems'],
    },
    Notification: {
      envName: 'NOTIFICATION_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
  },
  supportOperations: {
    SupportTicket: {
      envName: 'SUPPORT_TICKET_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem'],
      indexNames: ['byRequester', 'byAdmin'],
    },
    SupportMessage: {
      envName: 'SUPPORT_MESSAGE_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
      indexNames: ['byTicket'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    Notification: {
      envName: 'NOTIFICATION_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    User: {
      envName: 'USER_TABLE_NAME',
      actions: ['dynamodb:GetItem'],
      indexNames: ['byRole'],
    },
  },
  notificationOperations: {
    Notification: {
      envName: 'NOTIFICATION_TABLE_NAME',
      actions: ['dynamodb:PutItem', 'dynamodb:UpdateItem'],
      indexNames: ['byRecipient'],
    },
  },
  userOperations: {
    User: {
      envName: 'USER_TABLE_NAME',
      actions: ['dynamodb:GetItem', 'dynamodb:UpdateItem'],
      indexNames: ['byRole'],
    },
    ActivityLog: {
      envName: 'ACTIVITY_LOG_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
    Notification: {
      envName: 'NOTIFICATION_TABLE_NAME',
      actions: ['dynamodb:PutItem'],
    },
  },
}

/**
 * Grants strictly required DynamoDB table and secondary-index actions to a backend Lambda.
 */
export function bindLeastPrivilegeTables(
  fn: FunctionTarget,
  tables: Record<BackendTableKey, ITable>,
  rules: Partial<Record<BackendTableKey, TableAccessRule>>,
): void {
  for (const [tableKey, rule] of Object.entries(rules) as Array<
    [BackendTableKey, TableAccessRule]
  >) {
    const table = tables[tableKey]
    fn.addEnvironment(rule.envName, table.tableName)

    if (rule.actions.length > 0) {
      Grant.addToPrincipal({
        grantee: fn.resources.lambda,
        actions: [...rule.actions],
        resourceArns: [table.tableArn],
      })
    }

    if (rule.indexNames && rule.indexNames.length > 0) {
      Grant.addToPrincipal({
        grantee: fn.resources.lambda,
        actions: ['dynamodb:Query'],
        resourceArns: rule.indexNames.map(
          (indexName) => `${table.tableArn}/index/${indexName}`,
        ),
      })
    }
  }
}

/**
 * Applies all backend Lambda least-privilege DynamoDB bindings uniformly.
 */
export function applyAllBackendTablePermissions(
  functions: Record<BackendFunctionKey, FunctionTarget>,
  tables: Record<BackendTableKey, ITable>,
): void {
  for (const fnKey of Object.keys(
    LAMBDA_TABLE_PERMISSIONS,
  ) as BackendFunctionKey[]) {
    bindLeastPrivilegeTables(
      functions[fnKey],
      tables,
      LAMBDA_TABLE_PERMISSIONS[fnKey],
    )
  }
}

function sanitizeSsmSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9_.-]/g, '-')
}

/**
 * Grants postConfirmation least-privilege DynamoDB GetItem/PutItem access strictly on the User table
 * via an SSM parameter + IAM policy scoped in the data stack (preventing auth <-> data stack cycles).
 */
export function applyPostConfirmationUserTablePermission(
  postConfirmation: PostConfirmationTarget,
  userTable: ITable,
): void {
  const dataStack = Stack.of(userTable)
  const namespace = dataStack.node.tryGetContext('amplify-backend-namespace')
  const name = dataStack.node.tryGetContext('amplify-backend-name')
  const deploymentType = dataStack.node.tryGetContext('amplify-deployment-type')

  const scopeSegment =
    typeof namespace === 'string' &&
    typeof name === 'string' &&
    typeof deploymentType === 'string'
      ? `${sanitizeSsmSegment(namespace)}/${sanitizeSsmSegment(name)}/${sanitizeSsmSegment(deploymentType)}`
      : dataStack.node.addr

  const userTableParamPath = `/amplify/warmthgrid/${scopeSegment}/POST_CONFIRMATION_USER_TABLE_NAME`

  new StringParameter(dataStack, 'PostConfirmationUserTableNameParam', {
    parameterName: userTableParamPath,
    stringValue: userTable.tableName,
  })

  const paramArn = Arn.format(
    {
      service: 'ssm',
      resource: 'parameter',
      resourceName: userTableParamPath.slice(1),
    },
    dataStack,
  )

  const policy = new Policy(dataStack, 'PostConfirmationUserTablePolicy', {
    statements: [
      new PolicyStatement({
        actions: ['dynamodb:GetItem', 'dynamodb:PutItem'],
        resources: [userTable.tableArn],
      }),
      new PolicyStatement({
        actions: ['ssm:GetParameter'],
        resources: [paramArn],
      }),
    ],
  })

  const role = postConfirmation.resources.lambda.role
  if (!role) {
    throw new Error('postConfirmation Lambda execution role is unavailable.')
  }
  policy.attachToRole(role)
  postConfirmation.addEnvironment('USER_TABLE_NAME_SSM_PATH', userTableParamPath)
}

/** Grants only user verification and named-group assignment on the configured Cognito pool. */
export function applyRoleApplicationCognitoPermissions(
  roleApplications: FunctionTarget,
  userPoolId: string,
  userPoolArn: string,
): void {
  roleApplications.addEnvironment('USER_POOL_ID', userPoolId)
  Grant.addToPrincipal({
    grantee: roleApplications.resources.lambda,
    actions: ['cognito-idp:AdminGetUser', 'cognito-idp:AdminAddUserToGroup'],
    resourceArns: [userPoolArn],
  })
}

/** Grants read-only Cognito attribute verification for syncing verified email changes. */
export function applyUserOperationsCognitoPermissions(
  userOperations: FunctionTarget,
  userPoolId: string,
  userPoolArn: string,
): void {
  userOperations.addEnvironment('USER_POOL_ID', userPoolId)
  Grant.addToPrincipal({
    grantee: userOperations.resources.lambda,
    actions: ['cognito-idp:AdminGetUser'],
    resourceArns: [userPoolArn],
  })
}
