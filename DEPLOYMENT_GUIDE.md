# WarmthGrid AI — Deployment Guide

This guide documents how the deployed AWS Amplify Gen 2 backend and static Amplify Hosting frontend are configured and updated without requiring a GitHub push or custom domain purchase.

---

## Deployed Topology

- **Region:** `ap-south-1` (Mumbai)
- **Backend:** AWS Amplify Gen 2 (`amplify/backend.ts`) managing Amazon Cognito, AWS AppSync GraphQL, 10 `nodejs22.x` Lambda functions, and 13 `PAY_PER_REQUEST` DynamoDB tables.
- **Frontend Hosting:** AWS Amplify Hosting (`WEB` static platform, branch `main`, `PRODUCTION` stage, manual prebuilt `dist/` upload).
- **Public URL:** [https://main.d1mulxif115bss.amplifyapp.com](https://main.d1mulxif115bss.amplifyapp.com)

---

## Manual Frontend Redeployment (No GitHub Required)

1. Confirm `amplify_outputs.json` targets the intended live backend environment (do not commit it; do not regenerate against an unintended environment).
2. Run validation and build the production bundle:
   ```powershell
   npx tsc -b --noEmit
   npm.cmd run lint
   node --test tests/*.test.mjs
   npm.cmd run build
   ```
3. Package the contents of `dist/` (at the ZIP root, using POSIX forward-slash `/` entry paths — prefer Python `zipfile` over Windows PowerShell `Compress-Archive` so Linux/CDN extraction preserves asset paths).
4. Create a manual deployment job in AWS Amplify Hosting (`aws amplify create-deployment`), upload the ZIP via HTTP `PUT` (`curl.exe -fsS -X PUT -H "Content-Type: application/zip" -T <zipPath> <zipUploadUrl>`), and start the job (`aws amplify start-deployment`).
5. Poll `aws amplify get-job` until `summary.status` equals `SUCCEED`.
6. Open the public URL and verify `/`, `/login`, direct refresh on nested routes, and browser console/network logs.

---

## SPA Fallback & Security Headers

The Amplify Hosting app is configured with:

- **SPA rewrite rule (HTTP `200`):** Rewrites all extensionless client-side routes (e.g., `/login`, `/donations`, `/admin/centres`, `/support`) to `/index.html` while serving static assets (`.js`, `.css`, `.svg`, `.json`, fonts, images) directly.
- **Security response headers:**
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

---

## Cost Profile

- **Amplify Hosting (Manual Prebuilt Static ZIP):** Pay-as-you-go with `$0/month` fixed fee and **0 build minutes consumed** (because `dist/` is built locally). Free Tier covers 5 GB stored and 15 GB served per month; beyond Free Tier, rates are `$0.023/GB-month` stored and `$0.15/GB` served. The current zipped bundle is ~`0.28 MB` (`~$0.000006/month` storage outside Free Tier).
- **Backend Services:** DynamoDB `PAY_PER_REQUEST`, Lambda, Cognito, and CloudWatch operate on usage-based pricing (currently within Always Free limits at low traffic).
- **Estimated December 2026 account spend:** `$0.00 USD` (verified `2026-12-20`).

---

## Amazon SES (Optional Email Delivery)

Outbound email notifications are intentionally unconfigured (`skipped_unconfigured`):
- SES remains in sandbox mode (`ProductionAccessEnabled: false`).
- No verified sender email/domain identity is configured.
- In-app notifications and support conversations work without SES.

To enable outbound email later:
1. Verify a sender email address or owned domain in Amazon SES (`ap-south-1`).
2. Request SES production access if sending to unverified recipients.
3. Configure `SES_SENDER_EMAIL` (and `SES_SANDBOX_MODE`) on the relevant Lambda functions and perform a live test send.
