# WarmthGrid AI

## Turning donated warmth into delivered warmth.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/Ahmed-coder874/WarmthGrid-AI/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/Ahmed-coder874/WarmthGrid-AI?style=social)](https://github.com/Ahmed-coder874/WarmthGrid-AI)
[![GitHub forks](https://img.shields.io/github/forks/Ahmed-coder874/WarmthGrid-AI?style=social)](https://github.com/Ahmed-coder874/WarmthGrid-AI)

---

### Live Application

- **Deployed URL:** https://main.d1mulxif115bss.amplifyapp.com
- **GitHub Repository:** https://github.com/Ahmed-coder874/WarmthGrid-AI

---

## About the Project

**WarmthGrid AI** is an AWS‑powered platform that coordinates winter relief donations, collection centres, shelters, and volunteers. The system ensures that donated warmth reaches those in need through a role‑based, rule‑based allocation engine built on Amazon Cognito, AWS AppSync, AWS Lambda, Amazon DynamoDB, and Amazon SES.

The project was created for **WeMakeDevs Winter Hacks 2026** (Theme: Winter & Festive‑Season Solutions).

---

## Problem Statement

Winter relief often suffers from fragmented coordination: donations are collected without a reliable matching system, shelters lack visibility into available supplies, and volunteers have no streamlined way to sign up for deliveries. This results in inefficiencies, duplicated efforts, and delayed assistance to vulnerable populations.

---

## Proposed Solution

WarmthGrid AI provides a unified platform that:

- Digitally registers donors, volunteers, and shelters.
- Enables controlled application and onboarding for volunteers and shelter coordinators.
- Tracks donations, inventory, and delivery assignments in real time.
- Uses a deterministic, rule‑based smart allocation engine to match donations with shelter needs.
- Maintains privacy‑protected audit logs and operational analytics.
- Supports administrator announcements and support conversations.

---

## Target Users

1. **Donor** – Individuals or organisations willing to donate warm clothing, blankets, or food items.
2. **Volunteer** – Participants who transport donations from collection centres to shelters.
3. **Shelter Coordinator** – Manages shelter intake, supply requests, and volunteer coordination.
4. **Admin** – Oversees the platform, user activation/deactivation, and announces campaigns.

---

## Key Features

- Role‑based authentication and onboarding.
- Donor registration with email confirmation.
- Cognito authentication with MFA challenge handling.
- Controlled volunteer and shelter coordinator applications.
- Collection‑centre management.
- Donation registration and tracking.
- Shelter supply requests.
- Privacy‑protected inventory.
- Explainable rule‑based smart allocation.
- Volunteer availability management.
- Delivery assignment and tracking.
- In‑app notifications.
- Support conversations.
- Administrator announcements.
- Audit logs.
- Operational analytics.
- User activation and deactivation.

---

## How the Platform Works

1. **Onboarding** – Users sign up via Cognito; donors and volunteers complete role‑specific forms.
2. **Donation Registration** – Donors list items; each entry is stored in DynamoDB and visible to authorised coordinators.
3. **Supply Request** – Shelter coordinators request specific items; the system logs the request.
4. **Smart Allocation** – A deterministic rule‑based engine matches available donations with shelter requests based on item type, quantity, and proximity.
5. **Volunteer Assignment** – Available volunteers are notified; they accept assignments and track delivery progress.
6. **Delivery Tracking** – Real‑time status updates are recorded; donors and shelters receive in‑app notifications.
7. **Audit & Analytics** – All actions are logged; administrators can view operational metrics.

---

## Technology Stack

### Frontend

- **React 19**
- **TypeScript 6**
- **Vite 8**
- **Tailwind CSS 4**
- **React Router 7**
- **Lucide React**

### Backend and Cloud

- **AWS Amplify Gen 2**
- **Amazon Cognito** (user pools, identity pools, MFA)
- **AWS AppSync GraphQL** (with VTL authorization guards)
- **AWS Lambda** (Node.js 22)
- **Amazon DynamoDB** (13 tables)
- **Amazon SES** (outbound email – configuration pending)
- **AWS Amplify Hosting**

### Testing and Tooling

- **ESLint 10**
- **TypeScript strict mode**
- **Node.js native test runner**
- **npm audit**

---

## AWS Architecture Details

- **13** DynamoDB tables.
- **10** Lambda functions.
- **34** AppSync Lambda data sources.
- **4** Cognito groups.
- **39** VTL authorization guards.
- **Deployment region:** `ap-south-1`.
- **AWS Amplify Gen 2** for full‑stack CI/CD.

---

## Role‑Based Access

| Role | Permissions |
|------|-------------|
| **Donor** | Register donations, view own donation status, receive notifications. |
| **Volunteer** | View available assignments, accept/reject deliveries, update delivery status. |
| **Shelter Coordinator** | Create/supply requests, view assigned volunteers, manage inventory. |
| **Admin** | Manage users (activate/deactivate), publish announcements, view audit logs, configure system settings. |

---

## Application Routes (React Router 7)

- `/` – Home page with campaign overview.
- `/login` – Cognito‑authenticated login.
- `/donor/register` – Donor onboarding.
- `/volunteer/apply` – Volunteer application.
- `/shelter/coordinator/register` – Shelter coordinator onboarding.
- `/donations` – List and register donations (authenticated).
- `/requests` – View/supply requests (shelter coordinators).
- `/assignments` – Delivery assignments (volunteers).
- `/notifications` – In‑app notifications.
- `/support` – Support conversation thread.
- `/admin` – Admin dashboard (announcements, user management, analytics).

---

## Screenshots

*(Placeholder – add screenshots of the UI during final preparation.)*

---

## Local Installation

```bash
# 1. Clone the repository
git clone https://github.com/Ahmed-coder874/WarmthGrid-AI.git
cd WarmthGrid-AI

# 2. Install dependencies
npm ci

# 3. Set up environment variables
# Copy .env.example to .env and fill in the required values (AWS AppSync URL, Cognito details, etc.)
cp .env.example .env

# 4. Run the development server
npm run dev
```

The application will be available at `http://localhost:5173` (Vite default).

---

## Development Commands

```bash
npm ci              # Install exact dependency versions
npm run dev         # Start Vite development server
npm run lint        # Run ESLint
npm run build       # Build for production
node --test tests/*.test.mjs  # Run test suite
npm audit --omit=dev  # Check for vulnerabilities (dev dependencies omitted)
```

---

## Deployment Instructions

The project is configured for **AWS Amplify Gen 2** deployment. Pushing to the `main` branch triggers the Amplify pipeline, which builds the frontend and provisions the backend resources (Cognito, AppSync, Lambda, DynamoDB, SES) in the `ap-south-1` region.

For manual deployment:

```bash
npm run build
amplify push   # or amplify publish for hosting only
```

Ensure the following AWS prerequisites are met before first deployment:

- Cognito user pool with MFA configured.
- AppSync API with VTL guards defined.
- DynamoDB tables created.
- SES verified sender email(s).

*Note:* Production Cognito MFA activation and Amazon SES outbound email configuration are pending AWS configuration prerequisites.

---

## Security and Privacy

- All authentication is handled via **Amazon Cognito** with password policies and optional MFA.
- AppSync uses **VTL authorization guards** (4 guards defined) to enforce role‑based access per resolver.
- DynamoDB data is encrypted at rest; IAM policies restrict access to authenticated roles only.
- Amazon SES outbound email is not fully configured; no emails are sent in the current prototype.
- No personal identifiers are stored beyond what is required for user onboarding; privacy‑protected inventory masks beneficiary details.
- Audit logs record all state changes for compliance and debugging.

---

## Testing and Quality Assurance

- **Unit tests** written using the Node.js native test runner (`tests/*.test.mjs`).
- **TypeScript strict mode** ensures compile‑time type safety.
- **ESLint** configured for React best practices and Airbnb‑style conventions.
- **npm audit** runs on CI to surface dependency vulnerabilities.
- End‑to‑end flows (onboarding → donation → allocation → delivery) are tested manually during hackathon demo periods.

---

## AI Tools Disclosure

- **Smart Allocation** is **deterministic and rule‑based**, not generative AI.
- No large language models or generative AI services are used in the core allocation engine.
- All AI‑related mentions in the project description are for branding purposes only; the platform relies on classical if/else logic and data mapping.

---

## Known Limitations

- Smart Allocation is deterministic and rule‑based, not generative AI.
- Production Cognito MFA activation is pending AWS configuration prerequisites.
- Amazon SES outbound email is not fully configured.
- Authenticated live testing for Volunteer and Shelter Coordinator roles remains pending.
- GPS tracking, live weather integration, geographic maps, SMS/push notifications, and QR delivery confirmation are planned features, not completed features.
- This is a hackathon prototype. Do not invent real‑world beneficiary numbers, donation totals, or impact statistics.

---

## Future Roadmap

- Integrate live weather data for demand forecasting.
- Add GPS‑based routing and real‑time delivery tracking.
- Implement SMS and push notifications for volunteer alerts.
- Add QR‑code delivery confirmation for beneficiaries.
- Expand smart allocation with machine‑learning‑enhanced prioritisation (while retaining rule‑base transparency).
- Multi‑region deployment and global scalability.
- Open‑source release of the allocation engine logic.

---

## Social Impact

WarmthGrid AI addresses a critical gap in winter relief coordination by enabling faster, more transparent matching of donated goods to those in need. The platform is designed to reduce waste, prevent duplication of effort, and ensure that vulnerable populations receive timely assistance. As a hackathon prototype, it demonstrates a functional architecture that can be extended for real‑world deployment in partnership with NGOs, municipal authorities, and community organisations.

---

---

## Documentation Index

The following documentation files are stored in the repository:

- `WINTER_HACKS_SUBMISSION.md`
- `SUBMISSION_METADATA.md`
- `PROJECT_ARCHITECTURE.md`
- `DEPLOYMENT_GUIDE.md`
- `SECURITY_OVERVIEW.md`
- `TESTING_REPORT.md`
- `HACKATHON_DEMO.md`
- `HACKATHON_PITCH.md`
- `SUBMISSION_CHECKLIST.md`

---

## Conclusion

WarmthGrid AI showcases how cloud‑native technologies can streamline winter relief operations. By leveraging AWS Amplify, Cognito, AppSync, and DynamoDB, the platform provides a scalable, secure, and role‑aware system for coordinating donations, volunteers, and shelters. While certain production‑grade features (MFA, SES, GPS, maps) are pending configuration, the prototype is fully functional and ready for hackathon evaluation and future expansion.

---
