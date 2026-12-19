import { defineFunction } from '@aws-amplify/backend'

export const dispatchDelivery = defineFunction({
  name: 'dispatch-delivery',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
})
