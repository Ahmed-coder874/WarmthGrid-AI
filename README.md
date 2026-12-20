# WarmthGrid AI

**Turning donated warmth into delivered warmth.**

An AWS-powered platform coordinating winter relief donations, collection centres, shelters, and volunteers.

- **Live Application:** [https://main.d1mulxif115bss.amplifyapp.com](https://main.d1mulxif115bss.amplifyapp.com)
- **Source Repository:** [https://github.com/Ahmed-coder874/WarmthGrid-AI](https://github.com/Ahmed-coder874/WarmthGrid-AI)
- **Hackathon:** WeMakeDevs Winter Hacks 2026 (Winter & Festive-Season Solutions)

---

## 1. Problem Statement

Every winter, community donors contribute coats, blankets, thermal wear, and heating kits while shelters face urgent overnight shortages. Yet donations, collection-centre storage capacity, shelter requests, and volunteer delivery availability are often tracked across disconnected spreadsheets, phone calls, and chat threads. That fragmentation causes storage overflows, mismatched supplies, delayed deliveries, poor privacy around donor and shelter records, and no dependable audit trail.

## 2. Target Users

- **Donors:** Individuals, community drives, and corporate contributors who want to check open drop-off capacity, register donations cleanly, and track status.
- **Collection-Centre & NGO Administrators:** Operators who register centres, monitor capacity, verify role requests, run allocations, manage users, review audit logs, and respond to support tickets.
- **Shelter Coordinators:** Shelter representatives who submit supply requests, view privacy-safe operational stock, and track incoming deliveries for their assigned shelters only.
- **Volunteers:** Delivery helpers who manage availability, review assigned runs, and confirm completion within vehicle capacity limits.

## 3. Proposed Solution

WarmthGrid AI unifies the winter-relief workflow inside one responsive, role-aware web application backed by AWS Amplify Gen 2. Every sensitive read and state transition is enforced server-side across Amazon Cognito groups, AWS AppSync field-level authorization, VTL pipeline guards, AWS Lambda transactional handlers, and Amazon DynamoDB.

---

## 4. Key Features

- **Role-Based Authentication & Onboarding:** Email sign-in, Donor self-registration (with optional E.164 phone number), email confirmation (`/confirm`), forgot/reset password flow, session restoration, cross-tab sync, safe account switching, and local **Cognito MFA challenge handling** (`EMAIL` OTP, `SMS` OTP, MFA method selection, setup prompts, and `TOTP` fallback) via Amazon Cognito. *(Server-side Cognito MFA activation remains pending AWS SES/SMS prerequisites and approval — live production currently reports `mfa_configuration: NONE`.)*
- **Controlled Role Applications:** Donors can apply for `Volunteer` or `ShelterCoordinator` access (`/request-access`) and track progress (`/my-applications`). Admins review submissions (`/admin/applications`), and approval assigns only the matching existing Cognito group.
- **Collection-Centre Management (Admin):** Create and update centres, operating hours, lead names, and capacity limits (`/admin/centres`), with capacity utilization bars and status (`open` / `near_capacity`).
- **Donation Registration & Tracking (Donor / Admin):** Check available centre capacity, register donations with review confirmation, view records/history/tracking tabs (`/donations`), and cancel unallocated donations atomically.
- **Shelter Requests & Masked Inventory (Coordinator / Admin):** Manage requests strictly for assigned shelters (`/shelters`) and inspect operational inventory (`/inventory`) with individual donor names masked server-side.
- **Explainable Rule-Based Allocation (Admin):** Compare live supply vs. open shelter demand (`/allocation`) and inspect deterministic priority scoring factors (urgency, proximity, inventory fit, weather exposure) before staging an atomic allocation.
- **Volunteer Dispatch & Delivery Tracking (Volunteer / Coordinator / Admin):** Assign available volunteers within vehicle capacity, toggle availability, unassign (Admin), and confirm delivery completions atomically (`/volunteers`, `/deliveries`).
- **In-App Notifications & Support Conversations:** Per-user notification bell and inbox (`/notifications`), threaded support tickets (`/support`, `/admin/support`), and Admin announcements (`/admin/users`).
- **Audit Log & Admin Operations:** Chronological backend `ActivityLog` feed (`/admin/activity`), live operational totals (`/analytics`), and user activation/deactivation (`/admin/users`).

---

## 5. How WarmthGrid AI Works

1. **Authenticate:** Users sign in through Amazon Cognito. A `post-confirmation` Lambda creates the user profile and places new signups strictly into the `Donors` group.
2. **Prepare Centres:** An Admin registers active collection centres with maximum unit capacities.
3. **Register & Track Donations:** Donors load open centres (using explicit minimal GraphQL `selectionSet` projections omitting Admin-only metadata) and submit donations through `registerDonation`, which atomically writes the `Donation`, increments `CollectionCentre.capacityUsed`, and logs an `ActivityLog` event.
4. **Request & Match Supplies:** Shelter Coordinators submit requests for assigned shelters. Admins run `generateAllocationRecommendations` and stage matches atomically via `stageAllocation`, creating linked `Allocation` and `Delivery` records while preventing over-allocation.
5. **Dispatch & Deliver:** Admins assign available volunteers within capacity limits; volunteers or Admins confirm delivery completion atomically, updating centre capacity and volunteer counters.
6. **Communicate & Audit:** Support tickets, notifications, and audit events keep all participants informed inside the app.

---

## 6. Technology Stack

- **Frontend:** React 19, TypeScript 6, Vite 8 (Rolldown code splitting), Tailwind CSS 4, React Router 7, Lucide React
- **AWS Cloud & Backend:** AWS Amplify Gen 2, Amazon Cognito User Pools, AWS AppSync GraphQL, AWS Lambda (`nodejs22.x`), Amazon DynamoDB (`PAY_PER_REQUEST`), AWS Amplify Hosting
- **Quality & Tooling:** ESLint 10, TypeScript strict mode, Node.js native test runner (`node --test`)

---

## 7. AWS Architecture

See [PROJECT_ARCHITECTURE.md](PROJECT_ARCHITECTURE.md) for the full Mermaid diagram, 13 DynamoDB models, 10 Lambda functions, and authorization matrix.

```text
Browser Client (React 19 + TypeScript + Vite 8)
  ├── AWS Amplify Hosting (Static SPA CDN + SPA fallback + HTTP security headers)
  ├── Amazon Cognito User Pool (Auth & 4 RBAC groups)
  └── AWS AppSync GraphQL (default userPool auth, field-level auth, 39 VTL guards)
        ├── Authorized DynamoDB reads (minimal selectionSet projections)
        └── 34 AWS_LAMBDA data sources → 10 nodejs22.x Lambda functions
              ├── Transactional reads/writes → 13 PAY_PER_REQUEST DynamoDB tables
              ├── Controlled group assignment → Amazon Cognito (role approval only)
              └── Optional email templates → Amazon SES (sandbox, unconfigured)
