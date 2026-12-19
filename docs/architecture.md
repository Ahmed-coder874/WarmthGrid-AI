# WarmthGrid AI — Architecture Reference

See the primary architecture document at [../PROJECT_ARCHITECTURE.md](../PROJECT_ARCHITECTURE.md) for the full Mermaid diagram, all 13 DynamoDB models, all 10 `nodejs22.x` Lambda functions, and core request flows.

## Summary

- **Frontend:** React 19, TypeScript 6, Vite 8, Tailwind CSS 4, hosted on AWS Amplify Hosting (`https://main.d1mulxif115bss.amplifyapp.com`) with SPA fallback rewrites and HTTP security headers.
- **Auth & API:** Amazon Cognito User Pools (`Admins`, `Donors`, `ShelterCoordinators`, `Volunteers`) + AWS AppSync GraphQL (default `userPool` auth, 34 `AWS_LAMBDA` data sources, 39 VTL pipeline guards).
- **Compute & Storage:** 10 active `nodejs22.x` Lambda functions + 13 active `PAY_PER_REQUEST` DynamoDB tables in `ap-south-1`.
- **Client Safety:** All 7 `client.models.*.list()` helpers in `src/lib/api.ts` use explicit minimal `selectionSet` projections omitting Admin-only and cross-owner attributes.
- **Operational Truth:** `resolveAppSyncFieldName` is deployed live across all AppSync Lambda handlers. Outbound Amazon SES email delivery remains intentionally unconfigured (`skipped_unconfigured`, sandbox mode); in-app notifications and support conversations are active. No internal AWS account IDs, API IDs, or User Pool IDs are committed to public documentation.
