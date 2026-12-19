import { defineFunction } from '@aws-amplify/backend'

export const supportOperations = defineFunction({
  name: 'support-operations-lambda',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
  memoryMB: 512,
  runtime: 22,
})
