# UAM development and release checks

Use the `feature/uam-v1-neon` branch from the inspection clone. Node.js 24 and npm are required.

```sh
npm ci
npm run check
npm test
npm run build
npm run build:public
```

The access build is `apps/uam-web/dist`. The website build is `dist/website`. The browser access link comes from `UAM_PUBLIC_URL` at website build time. All authenticated APIs use the access origin. Public feedback and guide APIs use the website origin. The release build serves the translated access entry at `/responses.html` and retains the historical page in source for inspection.

## Test together on localhost

For a signup test without email or SMS, run `npm.cmd run dev:local:signup` in Windows PowerShell and open `http://localhost:5273`. Use synthetic details and create a fresh test account. The flow stops at **Pending approval**, with no access to protected features. The localhost server keeps the test account in memory and discards it on restart. This mode uses no Neon database or delivery provider.

Run `npm run dev:local` from the repository root. It builds both apps and starts the website at `http://localhost:4173` and UAM at `http://localhost:5173`, with the same API handlers as Vercel. Use `localhost` in the browser and press Ctrl+C to stop both. Restart after code or configuration changes.

The pages and navigation work before provider setup. For API testing, create two ignored files in this clone using the variable names in `.env.example`:

- `.env.website.local` needs the development Neon `DATABASE_URL` for `niche_public_runtime` and its own `RATE_LIMIT_HMAC_KEY`.
- `.env.access.local` needs the separate development Neon `DATABASE_URL` for `uam_runtime`, `NEON_AUTH_BASE_URL`, HMAC keys and development email/SMS configuration. Add `http://localhost:5173` as a trusted origin in development Neon Auth. Use synthetic accounts and approved test destinations.

The launcher uses fixed local origins and strips inherited service credentials. Keep production connection strings out of these files. Without the development providers, the API returns an error for operations that require them. To test without a custom SMTP provider, use **Send email code** on the verification screen. Neon sends and verifies the code. Its shared email provider supports codes, while links require a custom provider. The app grants no access until Neon confirms the address and the other approval conditions are met.

Connected localhost QA used a temporary Neon project and synthetic data. It verified the browser handoff and Arabic direction, real sign-in and sign-out, denial of protected feedback for an unverified identity, feedback idempotency, origin checks, guide lookup and video range requests. Email delivery, SMS OTP and the approval flow still require configured development providers.

## Isolated provider setup

1. Create separate Development and Production Neon projects. Use only a Development Auth-enabled branch and a Development Vercel project for the first connected test. Keep Neon Data API disabled. Configure trusted origin, required verification by email link, custom SMTP, reset-session revocation and disabled production localhost. Test sign-in, reset, sign-out and cookie handling in a real Vercel preview before approving release.
2. Apply `packages/uam-neon/001-initial.sql` and `002-grants.sql` in order as the migration owner. The second migration creates group roles. Give the access project's login `uam_runtime` and the public website login `niche_public_runtime`. Use dedicated restricted login roles without inherited schema-owner privileges. Use separate credentials for migrations and the one-time admin bootstrap. Confirm each project's effective permissions under its runtime login.
3. Configure Vercel's website root at the repository root. Configure the access project's root at `apps/uam-web`, with access to files outside that directory for workspace imports. Set `UAM_APP_ORIGIN` to each project's exact HTTPS origin. Configure server secrets from `.env.example` as appropriate, with separate runtime database credentials. Set `UAM_PUBLIC_URL` on the website project to the access project's origin. Set genuine Twilio Verify and Resend credentials only on the access project. Exercise delivery with approved test recipients.
4. Onboard the reviewed first Super Admin as a normal requester and verify both channels. A designated operator checks the identity and sets `UAM_BOOTSTRAP_MEMBER_ID`, `DATABASE_MIGRATION_URL` and `NEON_AUTH_BASE_URL` in the secured operator environment. Run `node integrations/niche-of-truth/bootstrap-super-admin.ts`. The command is one-time and commits an audit event. Verify session-bound SMS step-up and use the dashboard to configure Admin permissions and scopes.
5. Replace the draft notice with the approved privacy text and notice version once the owner approves the actual language and field rules. The UAM API rejects production while the notice version begins with `draft`. Confirm eligibility, retention, privileged recovery and SMS/email choices before production approval.

The UAM interface supports English, Hindi, Malayalam and Arabic. Public-site links pass the selected locale through to UAM. The registration API records the language used for consent. Review final notice translations alongside the approved text before changing the version.

Both migrations and restricted-role behavior were verified on a temporary hosted Neon project with synthetic data. A synthetic Neon Auth session verified registration with the identity provider, sign-in, session lookup, the app access gate and sign-out through the proxy. The connected Preview checklist still covers browser cookies on Vercel, required email verification delivery, reset delivery and revocation, Twilio SMS, Resend invitations and the full approval flow.

## Migration and cutover

Keep the legacy source outside the runtime. Rehearse a scoped export of the two application tables and reconcile it with a synthetic Neon import before any production access. Record counts, unique IDs, date ranges, approved routing data and deletion deltas. Normalize guide numbers to E.164 and review incompatible rows. Under separate authorization, stage the Neon-backed releases, pause source writes, reconcile the final delta, validate Neon and switch the public and admin routes. Once Neon accepts production writes, use a tested Neon-backed rollback release and reconcile any writes that occurred after it. Provider readiness and production cutover require separate verification and approval.

The import utility accepts a JSON object with `feedback_entries` and `guide_numbers` arrays, using source column names and timestamps with offsets. It normalizes legacy digit-only guide numbers. Use `node integrations/niche-of-truth/import-website-data.ts <export-file> --validate` to check the export locally without a database connection. With separate migration authorization, `--apply` imports into empty target tables as a single transaction. Set `DATABASE_MIGRATION_URL` in the operator environment. Keep export files in approved encrypted storage outside the repository. For large volumes or a long write pause, agree on a batched loader and a reconciliation procedure before scheduling migration.
