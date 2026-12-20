# WarmthGrid AI — Testing Report

**Date:** `2026-12-20`

## Automated Verification Summary

*(Final run executed after the latest code updates; results recorded in the execution log below.)*

| Suite / Check | Command | Scope | Status |
| --- | --- | --- | --- |
| Frontend TypeScript | `npx tsc -b --noEmit` | All React/TS modules & MFA challenge types | **PASS** (exit 0) |
| Backend TypeScript | `npx tsc --noEmit -p amplify/tsconfig.json` | Amplify schema & 10 Lambda handlers | **PASS** (exit 0) |
| ESLint | `npm.cmd run lint` | Code quality, hooks, and TS lint rules | **PASS** (exit 0, 0 errors/warnings) |
| Unit / Auth / Synthesis Tests | `node --test tests/*.test.mjs` | 80 tests across 8 test files (incl. 18 MFA tests) | **PASS — 80/80** (`11.78s`) |
| Production Build | `npm.cmd run build` | Vite 8 Rolldown bundle & asset check | **PASS** (`773ms`) |
| Production Dependency Audit | `npm.cmd audit --omit=dev` | Runtime dependencies | **PASS — 0 vulnerabilities** |
| Secret & Demo Bundle Scan | Node scan across `dist/` & source | Keys, account/API/pool IDs, `DEMO_*` constants | **PASS — 0 matches** |

### Test Files (80 Tests Total)
1. `tests/auth-and-contracts.test.mjs` — Role-based redirects, `AuthPage` / `AuthContext`, role navigation, `apiErrors`, donation quantity invariants, and secret scan.
2. `tests/donor-access-regression.test.mjs` — 7 regression tests covering Donor collection-centre access (`selectionSet` omitting `adminUserId`), own-donation scoping, cross-Donor isolation, Admin-only rejections, Admin centre management, atomic `registerDonation`, and invalid/unauthorized rejections.
3. `tests/frontend-security-contracts.test.mjs` — Route guards, dev-only demo mode, sign-out cleanup, Admin centre route checks, and GraphQL error formatting.
4. `tests/lambda-workflows.test.mjs` — Identity validation, `resolveAppSyncFieldName` top-level `event.fieldName` compatibility across AppSync Lambdas, `stageAllocation`, `registerDonation`, `submitShelterRequest`, `assignVolunteerToDelivery`, `completeDelivery`, `postConfirmation`, coordinator reassignment lock/fencing + strongly consistent verification, and manifest checks.
5. `tests/master-features.test.mjs` — Email template escaping, `sendNotificationEmail` (`skipped_unconfigured` & dedupe), `userOperations`, `supportOperations`, `notificationOperations`, and `cancelMyDonation`.
6. `tests/mfa-auth.test.mjs` — 18 mocked/pure tests covering Email OTP & SMS OTP challenges, invalid/expired codes, 60s resend cooldown & in-memory-only credentials, MFA selection/setup/TOTP fallback, unverified phone/email guards, phone-overwrite regression guard, delivery/network/throttle errors, session gating, all 4 role routes, logout cleanup, password recovery, and optional E.164 registration validation. *(Mocked tests do NOT prove live Email or SMS delivery.)*
7. `tests/role-applications.test.mjs` — Schema bounds, atomic pending locks, verified Cognito email check, Admin-only review assigning only `Volunteers`/`ShelterCoordinators`, cursor validation.
8. `tests/schema-authorization.test.mjs` — Synthesized CDK/GraphQL SDL assertions (`identityClaim: "sub"`, disabled unsafe mutations/subscriptions, 39 VTL pipeline guards, least-privilege IAM & exact GSI policies).

## Live AWS Verification (`2026-12-20`)

- **Infrastructure:** 19 CloudFormation stacks, 13 `ACTIVE` DynamoDB tables, 10 `nodejs22.x` application Lambda functions, 34 AppSync `AWS_LAMBDA` data sources, 4 Cognito groups (`Admins`, `Donors`, `ShelterCoordinators`, `Volunteers`).
- **Live Data Counts:** `CollectionCentre: 1`, `RoleApplication: 2`, `User: 2`, remaining 10 tables `0` (zero synthetic/fake records seeded).
- **Resolver Inspection:** Verified live `Query.listCollectionCentres` pipeline order, `CollectionCentreAdminUserIdDataResolverFn` restricting `adminUserId` to `Admins`, `CollectionCentreRestrictedFilterGuard` blocking non-Admin `adminUserId` filters, and `QuerylistDonationsauth0Function` scoping `Donation` reads to `donorUserId == sub`.
- **SES Status (`ap-south-1`):** Sandbox mode (`ProductionAccessEnabled: false`, `SendingEnabled: true`, `EnforcementStatus: HEALTHY`, `Max24HourSend: 200`, `MaxSendRate: 1`, `SentLast24Hours: 0`, `EmailIdentities: 0`, `ConfigurationSets: 0`, account suppression enabled for `BOUNCE` and `COMPLAINT`).
- **CloudWatch (`donationoperationslambda`):** Confirmed the prior `event.info.fieldName` `TypeError` stopped after the `resolveAppSyncFieldName` redeploy; no unexpected runtime crash caused the Donor `Unauthorized` error.

## Role Verification Matrix

| Role | Verification Method | Status |
| --- | --- | --- |
| **Donor** | Manually verified authenticated end-to-end by project owner (`CollectionCentre` list, `Register Donation`, Records, History, Tracking) + 7 automated regression tests + live resolver checks | **PASS** |
| **Admin** | Collection-centre registration manually verified by owner; Admin routes, user management, applications, support, analytics, and allocations covered by automated tests & live resolver checks (full multi-entity browser smoke test pending operational seed records) | **PARTIAL** |
| **Volunteer** | Backend auth, manifest ownership, availability, and completion covered by automated tests; **0** Volunteer accounts currently in Cognito for live browser testing | **PARTIAL (untested live)** |
| **Shelter Coordinator** | Backend auth, shelter ownership, masked inventory, and reassignment fencing covered by automated tests; **0** Coordinator accounts currently in Cognito for live browser testing | **PARTIAL (untested live)** |

## Public Endpoint & Browser Verification (`2026-12-20`, Job `3`)

- **HTTP / SPA rewrite / header check (`curl.exe`):** `https://main.d1mulxif115bss.amplifyapp.com` returned **HTTP 200** for `/`, `/login`, `/register`, `/confirm`, `/donations`, `/admin/centres`, and `/nonexistent-route-check`, with `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` confirmed on `/`.
- **Interactive headless browser verification (unauthenticated public routes):** Verified desktop (`1280×800`) `/`, `/login` (initial + reload), `/register` (including live `"Mobile number (optional)"` E.164 hint), `/confirm`, `/donations` → `/login` redirect, and `/nonexistent-route-check` (`NotFoundPage`), plus mobile (`390×844`) `/` and `/login`. Result: **HTTP 200 across all routes, `0` console errors, `0` failed requests (`>= 400`), zero horizontal scrollbars**.
- **Authenticated browser verification:** Donor flow was manually verified earlier by the project owner; live Admin, Volunteer, Shelter Coordinator, and real Email/SMS OTP MFA sign-in tests remain pending manual sign-in and AWS SES/SMS setup.
