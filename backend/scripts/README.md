# Production RLS checks

These scripts intentionally target only project `kktbggtksdulwgemmccp`.
They require `SUPABASE_URL`, `SUPABASE_ANON_KEY` (a publishable key is also
supported), and `SUPABASE_SERVICE_ROLE_KEY` (service role or server secret
key) in the repository root `.env` or the process environment.

Run from `backend` after applying the hardening migration:

```sh
npm run test:rls:production
npm run test:workflow:production
```

The first script uses the Auth Admin API to create two confirmed email/password
accounts, signs in through the normal Auth API, then exercises Data API and
Storage access under their actual sessions. Both accounts are labelled with
server-managed `app_metadata.rls_test_suite = owner-hardening-v1`.

Generated passwords stay in the ignored root `.env.rls-test.local`. They are
never included in the JSON reports, console logs or source files. The accounts
and their labelled dummy fixtures are retained for manual checks. Temporary
Storage files are removed and test sessions signed out.

The second script starts the built Express app on an ephemeral localhost port,
using the production database. It verifies server-only writes, correct-owner
audit logs, approval/rejection, draft save/apply, cross-account denial and MCP
proposal creation. It does not deploy the backend to Render.

Results are written to `supabase/rls-test-results.json` and
`supabase/workflow-api-test-results.json`. A failure sets a nonzero exit code.
If the first suite is interrupted after seeding but before completing, run
`npm run test:rls:production -- --resume` to retain passed checks and continue.
Resume requires the same labelled accounts and exactly one fixture per table;
otherwise it stops. The report retains the previous interruption separately.
Reruns reuse only the labelled test accounts and reset the test date rows
(`2098-01-01`) for those accounts. Other fixture rows from earlier runs remain.

For deployment, set the server key in Render before deploying the updated
backend. Never put this key in a `VITE_*` variable. The database migration
removes browser writes to audit logs, MCP proposals and deadline plan drafts;
the updated backend is required for those write operations.
