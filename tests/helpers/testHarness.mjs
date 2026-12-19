import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(__dirname, '..', '..')

const require = createRequire(path.join(REPO_ROOT, 'package.json'))
const esbuild = require('esbuild')
const cdk = require('aws-cdk-lib')
const cognito = require('aws-cdk-lib/aws-cognito')
const lambda = require('aws-cdk-lib/aws-lambda')
const { AmplifyData, AmplifyDataDefinition } = require('@aws-amplify/data-construct')
const { DynamoDBDocumentClient } = require('@aws-sdk/lib-dynamodb')

/**
 * Bundles a TypeScript Lambda handler into an isolated temporary directory and loads its CJS exports.
 */
export async function loadTsModule(relativeEntryPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-test-mod-'))
  const outFile = path.join(tmpDir, 'bundle.cjs')

  const externalSdkPlugin = {
    name: 'external-node-modules',
    setup(build) {
      build.onResolve(
        { filter: /^(@aws-sdk\/.*|aws-cdk-lib(\/.*)?|@aws-amplify\/.*)$/ },
        (args) => ({
          path: require.resolve(args.path),
          external: true,
        }),
      )
    },
  }

  await esbuild.build({
    entryPoints: [path.join(REPO_ROOT, relativeEntryPath)],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node22',
    plugins: [externalSdkPlugin],
    outfile: outFile,
  })

  return {
    exports: require(outFile),
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  }
}

/**
 * Wraps DynamoDBDocumentClient.prototype.send with a test stub and guarantees restoration.
 */
export async function withMockDdb(mockSend, fn) {
  const originalSend = DynamoDBDocumentClient.prototype.send
  DynamoDBDocumentClient.prototype.send = async function mockedSend(command) {
    return mockSend(command)
  }
  try {
    return await fn()
  } finally {
    DynamoDBDocumentClient.prototype.send = originalSend
  }
}

/**
 * Runs Amplify schema transform + CDK synthesis + applyRestrictedFilterGuards into an isolated temp dir.
 */
export async function synthesizeDataConstruct() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-test-synth-'))

  const captureBackendPlugin = {
    name: 'capture-define-data',
    setup(build) {
      build.onResolve({ filter: /^@aws-amplify\/backend$/ }, () => ({
        path: 'virtual:amplify-backend-stub',
        namespace: 'stub',
      }))
      build.onLoad({ filter: /.*/, namespace: 'stub' }, () => {
        const dataSchemaPath = require
          .resolve('@aws-amplify/data-schema')
          .replace(/\\/g, '/')
        return {
          contents: `
            const { a } = require('${dataSchemaPath}');
            module.exports = {
              a,
              defineFunction: (p) => ({ props: p, getInstance: () => ({}) }),
              defineData: (p) => ({ __capturedData: p }),
            };
          `,
          loader: 'js',
          resolveDir: REPO_ROOT,
        }
      })
    },
  }

  const externalCdkPlugin = {
    name: 'external-cdk-amplify',
    setup(build) {
      build.onResolve(
        { filter: /^(aws-cdk-lib(\/.*)?|@aws-amplify\/.*)$/ },
        (args) => ({
          path: require.resolve(args.path),
          external: true,
        }),
      )
    },
  }

  const schemaOut = path.join(tmpDir, 'schema.cjs')
  const guardOut = path.join(tmpDir, 'guard.cjs')
  const permsOut = path.join(tmpDir, 'perms.cjs')

  await esbuild.build({
    entryPoints: [path.join(REPO_ROOT, 'amplify/data/resource.ts')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node22',
    plugins: [captureBackendPlugin],
    outfile: schemaOut,
  })

  await esbuild.build({
    entryPoints: [path.join(REPO_ROOT, 'amplify/data/filterGuard.ts')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node22',
    plugins: [externalCdkPlugin],
    outfile: guardOut,
  })

  await esbuild.build({
    entryPoints: [path.join(REPO_ROOT, 'amplify/backendPermissions.ts')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node22',
    plugins: [externalCdkPlugin],
    outfile: permsOut,
  })

  const { data } = require(schemaOut)
  const guardModule = require(guardOut)
  const permsModule = require(permsOut)

  const transformed = data.__capturedData.schema.transform()
  const sdl = transformed.schema

  const cdkOutDir = path.join(tmpDir, 'cdk.out')
  const app = new cdk.App({ outdir: cdkOutDir })
  const stack = new cdk.Stack(app, 'TestAuthStack', {
    env: { account: '111122223333', region: 'ap-south-1' },
  })
  const authNested = new cdk.NestedStack(stack, 'TestAuthNested')
  const userPool = new cognito.UserPool(authNested, 'TestPool')
  const postConfirmationLambda = new lambda.Function(
    authNested,
    'PostConfirmationFn',
    {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'index.handler',
      code: lambda.Code.fromInline('exports.handler = async () => {}'),
    },
  )

  const mkFn = (id) =>
    new lambda.Function(stack, id, {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'index.handler',
      code: lambda.Code.fromInline('exports.handler = async () => {}'),
    })

  const allocationEngineLambda = mkFn('AllocationEngineFn')
  const dispatchDeliveryLambda = mkFn('DispatchDeliveryFn')
  const shelterOpsLambda = mkFn('ShelterOperationsFn')
  const donationOpsLambda = mkFn('DonationOperationsFn')
  const activityFeedLambda = mkFn('ActivityFeedFn')
  const roleApplicationsLambda = mkFn('RoleApplicationsFn')
  const supportOpsLambda = mkFn('SupportOperationsFn')
  const notificationOpsLambda = mkFn('NotificationOperationsFn')
  const userOpsLambda = mkFn('UserOperationsFn')

  const functionNameMap = {
    FnGenerateAllocationRecommendations: allocationEngineLambda,
    FnStageAllocation: allocationEngineLambda,
    FnAssignVolunteerToDelivery: dispatchDeliveryLambda,
    FnCompleteDelivery: dispatchDeliveryLambda,
    FnGetMyAssignedDeliveryManifest: dispatchDeliveryLambda,
    FnUnassignDeliveryVolunteer: dispatchDeliveryLambda,
    FnSetVolunteerAvailability: dispatchDeliveryLambda,
    FnReassignShelterCoordinator: shelterOpsLambda,
    FnSubmitShelterRequest: shelterOpsLambda,
    FnEditShelterRequest: shelterOpsLambda,
    FnRegisterDonation: donationOpsLambda,
    FnCancelMyDonation: donationOpsLambda,
    FnAdminUpdateDonationStatus: donationOpsLambda,
    FnListOperationalDonations: donationOpsLambda,
    FnListActivityFeed: activityFeedLambda,
    FnSubmitRoleApplication: roleApplicationsLambda,
    FnListMyRoleApplications: roleApplicationsLambda,
    FnAdminListRoleApplications: roleApplicationsLambda,
    FnReviewRoleApplication: roleApplicationsLambda,
    FnGetMyProfile: userOpsLambda,
    FnUpdateMyProfile: userOpsLambda,
    FnSyncMyVerifiedEmail: userOpsLambda,
    FnAdminListUsers: userOpsLambda,
    FnAdminSetUserActiveStatus: userOpsLambda,
    FnCreateSupportRequest: supportOpsLambda,
    FnListMySupportRequests: supportOpsLambda,
    FnAdminListSupportRequests: supportOpsLambda,
    FnGetSupportConversation: supportOpsLambda,
    FnReplySupportRequest: supportOpsLambda,
    FnAdminUpdateSupportStatus: supportOpsLambda,
    FnListMyNotifications: notificationOpsLambda,
    FnMarkNotificationRead: notificationOpsLambda,
    FnMarkAllNotificationsRead: notificationOpsLambda,
    FnAdminCreateAnnouncement: notificationOpsLambda,
  }

  const dataApi = new AmplifyData(stack, 'TestData', {
    definition: AmplifyDataDefinition.fromString(sdl, {
      dbType: 'DYNAMODB',
      provisionStrategy: 'AMPLIFY_TABLE',
    }),
    authorizationModes: {
      defaultAuthorizationMode: 'AMAZON_COGNITO_USER_POOLS',
      userPoolConfig: { userPool },
      iamConfig: { enableIamAuthorizationMode: true },
    },
    functionNameMap,
    translationBehavior: {
      useSubUsernameForDefaultIdentityClaim: true,
    },
  })

  const attachedGuards = guardModule.applyRestrictedFilterGuards(dataApi)

  const wrapTarget = (fn) => ({
    addEnvironment: (name, value) => fn.addEnvironment(name, value),
    resources: { lambda: fn },
  })

  permsModule.applyAllBackendTablePermissions(
    {
      allocationEngine: wrapTarget(allocationEngineLambda),
      dispatchDelivery: wrapTarget(dispatchDeliveryLambda),
      shelterOperations: wrapTarget(shelterOpsLambda),
      donationOperations: wrapTarget(donationOpsLambda),
      activityFeed: wrapTarget(activityFeedLambda),
      roleApplications: wrapTarget(roleApplicationsLambda),
      supportOperations: wrapTarget(supportOpsLambda),
      notificationOperations: wrapTarget(notificationOpsLambda),
      userOperations: wrapTarget(userOpsLambda),
    },
    dataApi.resources.tables,
  )

  permsModule.applyUserOperationsCognitoPermissions(
    wrapTarget(userOpsLambda),
    userPool.userPoolId,
    userPool.userPoolArn,
  )

  permsModule.applyPostConfirmationUserTablePermission(
    wrapTarget(postConfirmationLambda),
    dataApi.resources.tables.User,
  )

  permsModule.applyRoleApplicationCognitoPermissions(
    wrapTarget(roleApplicationsLambda),
    userPool.userPoolId,
    userPool.userPoolArn,
  )

  const assembly = app.synth()
  const rootTemplate = assembly.getStackByName('TestAuthStack').template
  const files = fs.readdirSync(cdkOutDir)
  const compiledSchemaFile = files.find((f) => f.endsWith('.graphql'))
  const compiledSchema = fs.readFileSync(
    path.join(cdkOutDir, compiledSchemaFile),
    'utf8',
  )

  const nestedTemplates = {}
  for (const file of files) {
    if (file.endsWith('.nested.template.json')) {
      nestedTemplates[file] = JSON.parse(
        fs.readFileSync(path.join(cdkOutDir, file), 'utf8'),
      )
    }
  }

  const readFunctionVtl = (fnConfigName, kind = 'RES') => {
    for (const ntpl of Object.values(nestedTemplates)) {
      for (const res of Object.values(ntpl.Resources || {})) {
        if (
          res.Type === 'AWS::AppSync::FunctionConfiguration' &&
          res.Properties?.Name === fnConfigName
        ) {
          const s3Loc =
            kind === 'REQ'
              ? res.Properties.RequestMappingTemplateS3Location
              : res.Properties.ResponseMappingTemplateS3Location
          const m = JSON.stringify(s3Loc || '').match(/([0-9a-f]{64}\.vtl)/)
          if (m) {
            return fs.readFileSync(path.join(cdkOutDir, `asset.${m[1]}`), 'utf8')
          }
          return kind === 'REQ'
            ? res.Properties.RequestMappingTemplate || ''
            : res.Properties.ResponseMappingTemplate || ''
        }
      }
    }
    throw new Error(`AppSync FunctionConfiguration not found: ${fnConfigName}`)
  }

  const findResolver = (typeName, fieldName) => {
    for (const ntpl of Object.values(nestedTemplates)) {
      for (const res of Object.values(ntpl.Resources || {})) {
        if (
          res.Type === 'AWS::AppSync::Resolver' &&
          res.Properties?.TypeName === typeName &&
          res.Properties?.FieldName === fieldName
        ) {
          return res.Properties
        }
      }
    }
    throw new Error(`AppSync Resolver not found: ${typeName}.${fieldName}`)
  }

  const findGuardFnLogicalPrefix = (policyId) => {
    const entry = Object.entries(rootTemplate.Resources || {}).find(
      ([k, r]) =>
        r.Type === 'AWS::AppSync::FunctionConfiguration' && k.includes(policyId),
    )
    if (!entry) {
      throw new Error(`Guard AppSync FunctionConfiguration not found: ${policyId}`)
    }
    return entry
  }

  return {
    sdl,
    compiledSchema,
    rootTemplate,
    nestedTemplates,
    attachedGuards,
    guardModule,
    readFunctionVtl,
    findResolver,
    findGuardFnLogicalPrefix,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  }
}
