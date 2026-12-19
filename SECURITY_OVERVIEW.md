# WarmthGrid AI — Security Overview

This document summarizes the implemented security architecture, controls verified in automated tests and live AWS configuration, and known remaining hardening opportunities.

---

## Authentication & Role Assignment

- **Amazon Cognito User Pool** is the default AppSync authorization mode (`userPool`). Unauthenticated public GraphQL access (`apiKey`) is disabled.
- **No self-elevation:** Public signup assigns only the `Donors` group inside the `post-confirmation` Lambda trigger. Privileged roles (`Admins`, `ShelterCoordinators`, `Volunteers`) cannot be selected client-side.
- **Role approval controls:** `reviewRoleApplication` requires the `Admins` group, verifies the target Cognito user's `sub` via `AdminGetUser`, and can assign only `Volunteers` or `ShelterCoordinators` (never `Admins`).
- **Owner identity standardization:** Every `ownerDefinedIn` authorization rule explicitly binds `.identityClaim('sub')` and stores bare Cognito `sub` values (never usernames, emails, or `sub::username`).

---

## Authorization & Data Isolation

- **Frontend guards are UX only:** `ProtectedRoute`, `RoleRoute`, and `AdminRoute` improve navigation; AppSync and Lambda enforce the authoritative security boundary.
- **Minimal `selectionSet` projections:** All 7 `client.models.*.list()` helpers in `src/lib/api.ts` explicitly omit Admin-only and cross-owner fields (`CollectionCentre.adminUserId`, `Shelter.reassignment*`, `ShelterRequest.createdByUserId`, `Allocation.approvedByUserId`, `Delivery.assignedVolunteerUserId`, `Delivery.shelterCoordinatorUserId`).
- **Cross-shelter & cross-donor isolation:**
  - Donors can read only their own `Donation` rows (`donorUserId == sub`) and cannot cancel or register under another Donor's ID.
  - Shelter Coordinators read masked operational inventory (`listOperationalDonations`) with individual donor names withheld; direct access to other shelters' records is blocked.
  - Volunteers read only their own profile and assigned deliveries; `getMyAssignedDeliveryManifest` verifies active assignment, `Volunteer.userId == sub`, and `activeDeliveryId == delivery.id`.
- **Disabled direct mutations:** Direct client writes are disabled on `Donation` (`create`), `ShelterRequest` (`create`, `update`), `Allocation` (`create`), `Delivery` (`create`), `ActivityLog`, `RoleApplication`, `SupportTicket`, `SupportMessage`, and `Notification`.
- **VTL pipeline guards:** 39 AppSync pipeline guards (34 filter guards + 5 immutable input guards) reject probing of restricted fields via GraphQL filters (`eq`, `contains`, `beginsWith`, nested `and`/`or`/`not`) and block client edits to protected ownership/state fields.
- **DynamoDB integrity:** Multi-step state changes use optimistic conditions and atomic `TransactWriteItems` chunks. Shelter coordinator reassignment uses atomic locking, ownership version fencing, and strongly consistent `BatchGetItem` verification.

---

## Secrets, Frontend Bundle, & Headers

- **No hardcoded credentials:** `src/` and `dist/` scans returned **0 matches** for AWS access keys, session keys, private keys, account IDs, or bundled demo fixtures.
- **Public documentation hygiene:** Account IDs, API IDs, User Pool IDs, and internal endpoints are excluded from public docs.
- **Amplify Hosting HTTP security headers:** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- **Unsafe DOM scan:** `src/` returned **0 occurrences** of `dangerouslySetInnerHTML`, `eval(`, `innerHTML`, or `console.log(`.

---

## Dependency Security Audit (`2026-12-20`)

- **Production runtime (`npm audit --omit=dev`):** **0 vulnerabilities**.
- **Development/build tooling (`npm audit`):** 53 transitive advisories (`4` critical, `38` high, `11` moderate), concentrated inside `@aws-amplify/backend`, `@aws-amplify/backend-cli`, and GraphQL codegen dependencies. These packages are **not** bundled into the browser `dist/` output and were **not** force-downgraded (because `npm audit fix --force` proposes breaking downgrades to `@aws-amplify/backend@0.5.1`). Monitor upstream Amplify Gen 2 releases to upgrade safely.

---

## Remaining Hardening Recommendations

- Enable Cognito MFA (optional or required for `Admins`).
- Enable DynamoDB Point-in-Time Recovery (PITR) for production workloads.
- Enable AppSync request logging, X-Ray tracing, and finite CloudWatch log retention policies.
- Consider removing the unused `AWS_IAM` additional auth mode if no external IAM client requires it, or keeping it strictly limited to backend service principals (already enforced by VTL guards rejecting Identity Pool IAM).
- Add a verified `Content-Security-Policy` header after testing against Cognito, AppSync, and font origins.
