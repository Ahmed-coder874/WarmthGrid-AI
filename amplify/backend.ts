import { defineBackend } from '@aws-amplify/backend'
import { auth } from './auth/resource.js'
import {
  applyAllBackendTablePermissions,
  applyPostConfirmationUserTablePermission,
  applyRoleApplicationCognitoPermissions,
  applyUserOperationsCognitoPermissions,
  type BackendTableKey,
} from './backendPermissions.js'
import { applyRestrictedFilterGuards } from './data/filterGuard.js'
import { data } from './data/resource.js'
import { activityFeed } from './functions/activity-feed/resource.js'
import { allocationEngine } from './functions/allocation-engine/resource.js'
import { dispatchDelivery } from './functions/dispatch-delivery/resource.js'
import { donationOperations } from './functions/donation-operations/resource.js'
import { notificationOperations } from './functions/notification-operations/resource.js'
import { postConfirmation } from './functions/post-confirmation/resource.js'
import { shelterOperations } from './functions/shelter-operations/resource.js'
import { roleApplications } from './functions/role-applications/resource.js'
import { supportOperations } from './functions/support-operations/resource.js'
import { userOperations } from './functions/user-operations/resource.js'
import type { ITable } from 'aws-cdk-lib/aws-dynamodb'

const backend = defineBackend({
  auth,
  data,
  postConfirmation,
  allocationEngine,
  dispatchDelivery,
  shelterOperations,
  donationOperations,
  activityFeed,
  roleApplications,
  supportOperations,
  notificationOperations,
  userOperations,
})

const tables = backend.data.resources.tables as Record<BackendTableKey, ITable>

applyAllBackendTablePermissions(
  {
    allocationEngine: backend.allocationEngine,
    dispatchDelivery: backend.dispatchDelivery,
    shelterOperations: backend.shelterOperations,
    donationOperations: backend.donationOperations,
    activityFeed: backend.activityFeed,
    roleApplications: backend.roleApplications,
    supportOperations: backend.supportOperations,
    notificationOperations: backend.notificationOperations,
    userOperations: backend.userOperations,
  },
  tables,
)

applyPostConfirmationUserTablePermission(backend.postConfirmation, tables.User)

applyRoleApplicationCognitoPermissions(
  backend.roleApplications,
  backend.auth.resources.userPool.userPoolId,
  backend.auth.resources.userPool.userPoolArn,
)

applyUserOperationsCognitoPermissions(
  backend.userOperations,
  backend.auth.resources.userPool.userPoolId,
  backend.auth.resources.userPool.userPoolArn,
)

applyRestrictedFilterGuards(backend.data)
