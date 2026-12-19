import { Amplify } from 'aws-amplify'
import outputs from '../../amplify_outputs.json'

Amplify.configure(outputs)

console.info('[WarmthGrid] AWS Amplify configured successfully.')
