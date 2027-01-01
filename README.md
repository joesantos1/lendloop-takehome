# LendLoop

**Borrow what you need. Lend what you don't.**

A neighborhood tool-lending board with automated workflows, built as a
take-home assignment. Neighbors list tools they are willing to lend, request
to borrow from each other for a date range, and receive automated
notifications and overdue reminders handled by n8n.

Stack: **Next.js (App Router) · TypeScript · Clerk · Convex · n8n**

## Quick start (demo mode, zero accounts)

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without Clerk/Convex keys the app runs in
**demo mode**: fictional in-memory data, with a user switcher so you can see
the borrower, lender and admin experiences. Every flow works — listing,
editing, requesting, approving/declining, marking returned, category
filtering, trusted-lender marks and automation activity — but nothing
persists and nothing leaves the browser.

## Full setup (Clerk + Convex + n8n)

1. **Clerk**: create an application at https://dashboard.clerk.com, enable
   the Convex JWT template (audience `convex`), and copy the publishable
   key, secret key and issuer domain.
2. **Convex**: run `npx convex dev` once to create/link a deployment. This
   also regenerates `convex/_generated/` with exact types (the committed
   files are minimal placeholders so the project builds before a deployment
   exists). Set these Convex environment variables in the dashboard:
   - `CLERK_JWT_ISSUER_DOMAIN`
   - `AUTOMATION_SHARED_SECRET` — a long random value you generate
   - `N8N_WEBHOOK_URL` — e.g. `http://localhost:5678/webhook/lendloop-request-notification`
     (use a public URL/tunnel if Convex Cloud must reach your local n8n)
3. **App env**: copy `.env.example` to `.env.local` and fill in
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and
   `NEXT_PUBLIC_CONVEX_URL`.
4. **Admin role**: new users default to `user` and cannot self-promote.
   Promote an admin deliberately by editing the `role` field of their row
   in the Convex dashboard.
5. **n8n**: `AUTOMATION_SHARED_SECRET=<same value> CONVEX_SITE_URL=https://<deployment>.convex.site docker compose up -d`,
   open http://localhost:5678, import the three workflows from `n8n/`,
   set **LendLoop - Error handler** as the Error Workflow in the other two
   workflows' settings, and activate them.

## Architecture

```
Browser ── Clerk session ──▶ Next.js (App Router)
   │                              │
   └──── Convex React client ─────┤
                                  ▼
                        Convex functions (RBAC enforced here)
                          │                ▲
              signed webhook (HMAC)        │ signed HTTP endpoints
                          ▼                │
                        n8n workflows ─────┘
              (request notification · daily overdue reminders · error handler)
```

- `app/`, `components/` — UI. `Board.tsx` is the shared authenticated
  experience; `ConvexApp.tsx` wires it to Clerk + Convex; `DemoApp.tsx`
  wires the same board to fictional local data.
- `convex/schema.ts` — `users`, `tools`, `requests`, `automationEvents`.
- `convex/tools.ts`, `convex/requests.ts`, `convex/users.ts` — queries and
  mutations. **Authorization lives here, not in the UI**: every function
  resolves the caller from the Clerk identity and checks ownership/role.
- `convex/automation.ts` — outbound signed webhook to n8n (scheduled from
  mutations, retried with backoff, failures recorded, mock mode when n8n
  is not configured) and the overdue-loans query.
- `convex/http.ts` — inbound signed HTTP endpoints for n8n.
- `n8n/*.json` — exported workflows, no secrets inside.
- `lib/domain.ts`, `lib/hmac.ts` — shared validation/overlap logic and
  HMAC signing, covered by `tests/`.

### Roles and rules

- **Public**: read-only list of available tools, **name and category only**
  — no owner details — plus a "Sign in to lend or borrow" button (Clerk).
- **user**: create/edit/delete only their own listings; request tools for a
  date range (not their own, no overlap with approved loans);
  approve/decline requests on their own tools; mark their loans returned.
- **admin**: everything a user can do, plus remove any listing, view all
  loans, and mark a lender as **Trusted Lender**.
- Views: all tools with availability + category filter, My listings,
  My requests, Incoming requests, and (admin) all loans + lenders.
- Each loan shows recent automation activity, e.g. "Overdue reminder sent
  · 2 days ago".

## Automation design (n8n)

1. **Request notification** (`n8n/request-notification.json`): Convex calls
   the n8n webhook when a borrow request is created or changes status
   (approved/declined/returned). The workflow verifies the HMAC signature,
   then notifies the relevant user — a logged mock notification in this
   take-home, with the exact node where email/Slack/Discord would plug in.
2. **Overdue reminders** (`n8n/overdue-reminders.json`): a daily schedule
   fetches overdue loans from the Convex HTTP endpoint (signed request),
   sends a reminder per borrower (mock log), and writes the reminder
   status back to Convex.
3. **Error handler** (`n8n/error-handler.json`): selected as the Error
   Workflow for the other two, so failed runs surface as structured logs
   instead of failing silently.

Reliability choices:

- **Signed both directions**: HMAC-SHA256 over `${timestamp}.${body}` with
  a 5-minute timestamp window (replay limiting), constant-time comparison
  on the n8n side, Web Crypto verification on the Convex side.
- **Secrets only in environment variables / n8n credentials** — never in
  code or in the exported workflow JSON.
- **Idempotent write-backs**: every automation side effect carries an
  idempotency key (request + event, or request + reminder + day) stored
  once in `automationEvents`; retries deduplicate instead of creating
  duplicate reminders or audit rows.
- **Retries with backoff** on both sides, plus recorded failure events so
  a broken integration is visible in the app itself.

## Security and data-minimization decisions

- **Public surface is minimal**: signed-out visitors receive tool name and
  category only. Owner identity, condition and description require sign-in.
- **RBAC in Convex functions**, not just hidden buttons: ownership and
  role are checked server-side on every read/write that needs them.
- **No self-promotion**: role defaults to `user`; admin is granted
  out-of-band in the Convex dashboard.
- **Minimal webhook payloads**: ids, tool name, dates and status only. No
  email addresses or contact details travel to n8n; a production notifier
  resolves recipients through its own credentialed lookup.
- **Input validation on both sides**: length/category/date-range checks in
  the UI and again in Convex mutations; overlap checks prevent double
  lending.
- **Soft deletes** for listings, preserving loan and automation audit
  history.
- **Security headers** (nosniff, frame denial, referrer and permissions
  policies) on every route.
- **No secrets, no real data in this repo**: demo data is fictional and
  `.env*` files are git-ignored except `.env.example`.

## What I would change for production

- Real notification channels (transactional email with unsubscribe and
  bounce handling) instead of mock logs; per-user notification preferences.
- Verify webhook signatures against the **raw request body** in n8n
  (this take-home re-serializes the parsed JSON, which is stable for our
  own payloads but less strict than raw-body verification).
- Rate limiting and abuse controls on request creation; image uploads with
  type/size validation and malware scanning if photos are added.
- Pagination and search indexes as listings grow; availability computed
  from a materialized calendar instead of scanning approved loans.
- Audit log UI for admin actions; data-retention and account-deletion
  flows (right to erasure) with export of a user's own data.
- Observability: structured logs, error tracking (e.g. Sentry) and
  alerting on automation failures beyond the n8n error workflow;
  uptime checks on the Convex HTTP endpoints.
- Backups/point-in-time recovery review for Convex, secret rotation
  runbook for `AUTOMATION_SHARED_SECRET`, and separate dev/staging/prod
  deployments for Clerk, Convex and n8n.
- Accessibility pass (focus states, labels, contrast) and end-to-end
  tests against a seeded Convex deployment.

## Verification

```bash
npm test            # vitest: date overlap, validation, overdue, HMAC
npm run typecheck   # app + convex TypeScript
npm run build       # production build (demo mode without keys)
```

See `VERIFICATION.md` for the exact commands and results recorded for
this submission, including what could not be exercised without live
Clerk/Convex/n8n accounts.
