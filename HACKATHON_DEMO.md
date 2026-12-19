# WarmthGrid AI — Hackathon Demo Runbook

**Live Public URL:** [https://main.d1mulxif115bss.amplifyapp.com](https://main.d1mulxif115bss.amplifyapp.com)

## Before Presenting (2-Minute Checklist)

1. Open the live URL on desktop and verify the landing page loads cleanly over HTTPS.
2. Have authorized test accounts ready for **Admin** and **Donor** (plus optional approved Volunteer / Shelter Coordinator accounts if demonstrating those roles live). Never show passwords, MFA codes, or tokens on screen.
3. Confirm genuine records exist (do **not** fabricate impact numbers or claim demo records are live AWS data).
4. Optional backup: run `npm.cmd run dev` locally with **Local Demo Mode** if venue Wi-Fi drops, and clearly announce it is simulated browser-local data.

---

## Live Demo Sequence (5–7 Minutes)

### 1. Problem & Overview (30 seconds)
Open `/` on the live URL. Introduce the tagline — *Turning donated warmth into delivered warmth* — and explain how fragmented spreadsheets slow winter relief between donors, collection centres, shelters, and volunteers. Point out the role-based AWS architecture (Cognito, AppSync, Lambda, DynamoDB) and honest capability labels.

### 2. Authentication & Security Boundary (30 seconds)
Navigate directly to `/donations` while signed out to show immediate redirect to `/login`. Explain that public self-registration (`/register`) creates **Donors only** via the post-confirmation Lambda trigger — users cannot self-assign privileged roles.

### 3. Admin Collection-Centre Management (60 seconds)
1. Sign in as **Admin** (lands on `/admin`).
2. Highlight the Admin Overview cards and live operational snapshot.
3. Open **Collection Centre Management** (`/admin/centres`) and show the registered collection centre with capacity bar.
4. Briefly show **Admin Applications** (`/admin/applications`), **User Management** (`/admin/users`), and **Activity Feed** (`/admin/activity`).

### 4. Donor Donation Registration & Tracking (90 seconds)
1. Sign out (or use a second browser profile) and sign in as **Donor**.
2. Open **My Donations** (`/donations`) — show the live collection centre loaded without exposing Admin-only metadata (`adminUserId`).
3. Click **Register Donation**, fill in a genuine winter supply batch, review the confirmation step, and submit (only if creating a real test entry).
4. Show the new record immediately across **Overview**, **History**, and **Tracking**, refresh the browser to prove DynamoDB persistence, and show that unallocated donations can be cancelled cleanly by their owner.

### 5. Shelter Operations & Masked Inventory (45 seconds)
Explain (or sign in as a **Shelter Coordinator**) how `/inventory` masks individual donor names server-side via `listOperationalDonations`, while `/shelters` scopes shelter requests strictly to the assigned coordinator using bare Cognito `sub` ownership and reassignment fencing.

### 6. Volunteer Delivery & Smart Allocation (60 seconds)
Show `/allocation` (deterministic, explainable rule-based scoring — urgency, proximity, inventory fit, weather exposure — never misrepresented as generative AI) and `/deliveries` / `/volunteers` (atomic assignment, capacity checks, and completion transitions).

### 7. In-App Notifications & Support (30 seconds)
Open the **Notification Bell** (`/notifications`) and **Support & Messages** (`/support` or Admin `/admin/support`). Mention honestly that outbound Amazon SES email delivery is intentionally left unconfigured in sandbox mode while in-app notifications and support conversations are active.

### 8. Impact & Honest Close (30 seconds)
Open `/analytics` (Admin) to show live totals derived from DynamoDB. Close by summarizing the three innovations (end-to-end role-scoped AWS workflow, explainable allocation, defense-in-depth authorization) and honest limitations (no live GPS/SMS/QR/weather feeds yet).

---

## Disclosures to State Clearly

- Smart Allocation is **deterministic rule-based scoring**, not generative/predictive AI.
- Outbound **email via Amazon SES** is implemented in code (`skipped_unconfigured`) awaiting sender identity verification and production access.
- Live operational counts reflect genuine DynamoDB entries only — zero seeded fake impact totals.
- Volunteer and Shelter Coordinator end-to-end live testing requires approved accounts assigned to those Cognito groups.
