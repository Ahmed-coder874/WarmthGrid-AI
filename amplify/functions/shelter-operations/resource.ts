import { defineFunction } from '@aws-amplify/backend'

export const shelterOperations = defineFunction({
  name: 'shelter-operations',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
})
