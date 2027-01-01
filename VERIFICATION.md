# Verification record — 2026-12-31

Environment: Node v24.22.1, npm 10.9.4. Installed: next 15.5.31,
react 19.3.1, convex 1.52.0, @clerk/nextjs 6.39.12, typescript 5.7,
vitest 2.1.9.

## Commands run

| Command | Result |
| --- | --- |
| `npm install` | OK |
| `npm test` | 7/7 tests passed (`tests/domain.test.ts`: date overlap, date-range and tool-input validation, overdue rule, HMAC sign/verify incl. tampered body, wrong secret, stale timestamp) |
| `npm run typecheck` | OK — app (`tsc --noEmit`) and Convex (`tsc -p convex/tsconfig.json --noEmit`) |
| `npm run build` | OK — production build, `/` static, 163 kB first load |
| `npm run start` + `curl http://localhost:3107/` | HTTP 200; page contains LendLoop, tagline, demo mode and seed listings |
| `python3 -m json.tool n8n/*.json` | All three workflow files are valid JSON |
| Secret-pattern grep over the repo (excluding node_modules/.next) | Clean — no keys, tokens or passwords |

## Honest limitations of this verification

- **No live Clerk/Convex/n8n accounts were used.** `npx convex codegen`
  requires a configured deployment (`No CONVEX_DEPLOYMENT set`), so
  `convex/_generated/` contains documented minimal placeholders that
  `npx convex dev` regenerates exactly. Convex functions are typechecked
  and follow the documented APIs, but were not executed against a real
  deployment in this environment.
- The n8n workflows were validated as JSON and written against the
  documented node schemas, but not imported into a running n8n instance
  here. After import, set the Error Workflow and environment variables
  as described in the README, then activate.
- Demo mode is the click-through path without accounts; it mirrors the
  same ownership/overlap/validation rules locally with fictional data.
