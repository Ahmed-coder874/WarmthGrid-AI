import { defineFunction } from '@aws-amplify/backend'

export const allocationEngine = defineFunction({
  name: 'allocation-engine',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
})
