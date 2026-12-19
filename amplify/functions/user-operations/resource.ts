import { defineFunction } from '@aws-amplify/backend'

export const userOperations = defineFunction({
  name: 'user-operations-lambda',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
  memoryMB: 512,
  runtime: 22,
})
