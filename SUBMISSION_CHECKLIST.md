# Winter Hacks 2026 — Submission Checklist

**Live Application URL:** [https://main.d1mulxif115bss.amplifyapp.com](https://main.d1mulxif115bss.amplifyapp.com)

---

## 1. Source Code & Quality
- [x] Complete React 19 + TypeScript 6 + Vite 8 + Tailwind CSS 4 frontend preserved and polished.
- [x] Role-based navigation, lazy route loading, Rolldown vendor chunk splitting (`index` chunk ~`20.7 kB` gzip).
- [x] Explicit minimal `selectionSet` projections on all 7 `client.models.*.list()` helpers (fixes Donor `CollectionCentre.adminUserId` error and 4 latent cross-role risks).
- [x] `OperationalDonationInventory` decoupled via `Promise.allSettled`.
- [x] Frontend TypeScript, backend TypeScript, ESLint, 62 automated tests, and production build verified (see [TESTING_REPORT.md](TESTING_REPORT.md)).
- [x] Production dependencies (`npm audit --omit=dev`): **0 vulnerabilities**.
- [x] Production `dist/` bundle scanned: **0 hardcoded credentials, account IDs, or demo fixtures**.

## 2. Backend & Cloud Deployment
- [x] AWS Amplify Gen 2 backend deployed in `ap-south-1`.
- [x] 13/13 DynamoDB tables `ACTIVE` (`PAY_PER_REQUEST`).
- [x] 10/10 `nodejs22.x` application Lambda functions `Active` (with `resolveAppSyncFieldName` deployed).
- [x] 34/34 AppSync `AWS_LAMBDA` data sources wired.
- [x] Amazon Cognito User Pool with `Admins`, `Donors`, `ShelterCoordinators`, `Volunteers` groups.
- [x] Live data preserved (`CollectionCentre: 1`, `RoleApplication: 2`, `User: 2`; zero synthetic seed records).

## 3. Public Hosting
- [x] AWS Amplify Hosting app deployed in `ap-south-1` via manual prebuilt `dist/` ZIP (no GitHub push required, no domain purchased).
- [x] SPA fallback rewrite (`200 → /index.html`) configured for client-side routes.
- [x] Security headers configured (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- [x] Public URL verified over HTTPS via `curl.exe` (HTTP `200` on `/`, `/login`, `/register`, `/confirm`, `/donations`, `/admin/centres`, `/nonexistent-route-check` + security headers).
- [ ] Perform quick interactive desktop/mobile browser walkthrough on the live public URL (automated browser subagent was cancelled before finishing) and capture final screenshots.

## 4. Authentication & Authorization
- [x] Public signup assigns `Donors` only (no self-elevation).
- [x] Forgot/reset password, session restoration, cross-tab sync, and safe account switching implemented.
- [x] 39 AppSync VTL pipeline guards and field-level auth protect Admin-only and cross-owner fields.
- [x] Live Donor workflow manually verified by project owner (centres, registration, records, history, tracking).
- [ ] Complete live browser smoke tests with approved `Volunteers` and `ShelterCoordinators` accounts (0 currently provisioned in Cognito).

## 5. Documentation & Pitch Materials
- [x] `README.md` refreshed with live URL and accurate deployed state (no internal AWS IDs).
- [x] `PROJECT_ARCHITECTURE.md` refreshed with Mermaid diagram, 13 models, and 10 Lambdas.
- [x] `DEPLOYMENT_GUIDE.md` created (manual hosting steps, SPA fallback, cost profile, SES status).
- [x] `SECURITY_OVERVIEW.md` created (auth/data isolation, bundle scan, dependency audit).
- [x] `TESTING_REPORT.md` created (automated + live AWS + role matrix).
- [x] `HACKATHON_DEMO.md` refreshed with practical 5–7 minute demo runbook.
- [x] `HACKATHON_PITCH.md` refreshed with innovations, achievements, impact, and roadmap.
- [x] `docs/architecture.md` aligned with live deployed state.

## 6. Pending Manual / Submission Metadata Items
- [ ] Attach team name, official hackathon submission portal URL, and GitHub repository URL (if/when you choose to push — nothing pushed here).
- [ ] Capture and attach authenticated screenshots from your signed-in Admin and Donor sessions if required by the submission portal.
- [ ] *(Optional post-hackathon)* Verify a sender identity in Amazon SES (`ap-south-1`) to enable outbound email notifications (currently `skipped_unconfigured`).
- [ ] Rehearse the 5–7 minute sequence in [HACKATHON_DEMO.md](HACKATHON_DEMO.md).

## Disclosed Limitations
- Deterministic rule-based allocation (not generative/predictive AI).
- Outbound email via SES inactive (sandbox mode, no verified sender); in-app notifications & support active.
- No live GPS telemetry, SMS/push alerts, QR sign-off, or live weather API integration.
- No collection-centre inactive/archived enum status (`open` / `near_capacity` only).
- `getMyAssignedDeliveryManifest` backend query implemented, UI manifest modal not yet wired.
- Dev-only transitive advisories exist in Amplify CLI/CDK tooling (not bundled into `dist/`); runtime deps have 0 vulnerabilities.
