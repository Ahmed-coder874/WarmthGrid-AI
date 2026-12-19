import { defineFunction } from '@aws-amplify/backend'

export const donationOperations = defineFunction({
  name: 'donation-operations',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
})
