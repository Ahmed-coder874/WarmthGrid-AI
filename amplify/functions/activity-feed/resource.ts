import { defineFunction } from '@aws-amplify/backend'

export const activityFeed = defineFunction({
  name: 'activity-feed',
  entry: './handler.ts',
  resourceGroupName: 'data',
  timeoutSeconds: 15,
})
