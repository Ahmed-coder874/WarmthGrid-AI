import { defineAuth } from '@aws-amplify/backend'
import { postConfirmation } from '../functions/post-confirmation/resource.js'

export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ['Admins', 'Donors', 'ShelterCoordinators', 'Volunteers'],
  triggers: {
    postConfirmation,
  },
  access: (allow) => [
    allow.resource(postConfirmation).to(['addUserToGroup']),
  ],
})
