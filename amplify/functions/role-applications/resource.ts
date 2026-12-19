import { defineFunction } from '@aws-amplify/backend'

export const roleApplications = defineFunction({
  name: 'role-applications',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 30,
})
