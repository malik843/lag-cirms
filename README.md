# LAG-CIRMS Demo

Cross-division case investigation record management prototype demonstrating identity-linked synthetic case lookups, handover requests, and hash-chained audit logging with the LagID Sandbox API.

> **All case data is synthetic. This is a demo, not a police system.**

**Live demo:** `<ADD URL AFTER DEPLOY>`

*Note: The free hosting instance sleeps after about 15 minutes of inactivity, so the first request can take up to a minute while the server wakes up.*

---

## The problem

When an incident or inquiry is recorded at one divisional desk, an investigating officer in another division often has no reliable way to see that a related case file already exists elsewhere—or even to confirm whether two paper entries refer to the same person. Without a shared identity anchor and accountable access controls, cross-division coordination relies on informal phone calls, delays handovers, and leaves no verifiable audit trail of who searched for whom and why.

## What the demo does

1. **Sign in by division and role** — Fictional officers and a supervisor sign in with division-scoped accounts (`Ikeja Division`, `Yaba Division`, `Lekki Division`).
2. **Search by LagID with a recorded purpose** — Every lookup requires a valid LagID (`LAG100001` or `LAG-YYYY-NNNN`) and a stated operational purpose before the server contacts the LagID Sandbox API.
3. **Review the live identity profile** — Opening **Review identity** fetches the live profile once from the sandbox and shows personal, contact, and registration details. The status badge is derived from linked cases: an identity with one or more linked cases is shown as **Suspect**, and an identity with none is shown as **Civilian**. Confirming an identity whose `verification_status` is `false` automatically acknowledges it for the records request, while the server-side gate and audit outcomes remain in force.
4. **View cross-division linked records & timeline** — Synthetic cases (`SYN-...`) associated with that LagID across all divisions are displayed alongside a combined chronological timeline, using neutral procedural wording (`Alleged: ...`). When no case is linked, a dedicated civilian page shows the **Civilian** status, the full identity profile, and a neutral statement that no linked case records were found in connected sources as of the retrieval time.
5. **Submit a cross-division handover request** — For a case held by another division, an officer can submit a reasoned handover request (`10–300` characters) and track it under **My Handover Requests**.
6. **Inspect and verify the hash-chained audit log** — Officers view their own logged actions; supervisors see all accounts and can filter by action type or by a LagID chosen from a server-provided list, then run **Verify chain** to check SHA-256 hash-chain integrity across every recorded event. Raw hashes are never shown in the UI.

## How it uses the LagID Sandbox API

All LagID Sandbox API requests are made exclusively by the Express server (`server/src/lib/lagIdClient.ts`) using the `X-API-Key` header; the API key never leaves the server.

- **Endpoints used:**
  - `GET /api/v1/identity/lag/{id}` — Single identity lookup during officer search, record retrieval, and the live identity-profile view. Search/record lookups are cached for three minutes; the details view always calls live and is never cached.
  - `POST /api/v1/identity/lag/batch` — Batch lookup used by `seed.ts` to validate every manifest LagID against live sandbox records before seeding.
  - `GET /api/v1/identity/verify?page=&limit=` — Paginated list endpoint exercised by `server/scripts/smoke.ts` to verify sandbox connectivity.
  - `GET /api/demo/test-ids` remains available for compatibility but is no longer called by the client.
- **Public search projection:** Upstream responses for search and records are validated with `zod` and stripped to the public identity fields `lagId`, `firstName`, `lastName`, `dateOfBirth`, `imageUrl` (`string | null`), and `verificationStatus` (`boolean`) before entering the short-lived (3-minute) in-memory cache. The HTTP response adds a server-computed `linkedCaseCount`, used only to choose the Suspect/Civilian badge and never cached with the upstream projection.
- **Live details projection:** `POST /api/identity/details` returns the live profile fields needed for identity review (`lagId`, names, date of birth, gender, marital status, phone, email, address, state of origin, nationality, occupation, place of birth, date of registration, verification status) plus the server-computed `linkedCaseCount`. Government identifier numbers (NIN, LASRRA ID, BVN or similar) and the image URL are excluded by the Zod projection.
- **`verification_status` and case-count handling:** The visible badge is based on linked cases, not `verification_status`: at least one linked case shows **Suspect**, zero linked cases shows **Civilian**. An identity with `verification_status: false` (such as `LAG100005`) still requires acknowledgement: `POST /api/records` returns `409 IDENTITY_NOT_CONFIRMED` (and logs `records_blocked_unverified`) unless `acknowledgeUnverified: true` is supplied. The client sends that acknowledgement automatically after the officer confirms the identity.

## What is real and what is simulated

Real: LagID identity lookups against the sandbox API; live identity profile lookup; multi-record association by LagID; cross-division presentation; authentication and role checks; the audit log with SHA-256 hash chain and tamper detection; handover requests stored in the database.

Simulated: all police case records (synthetic, clearly labelled SYN-); officers and divisions (demo accounts); handover has no approval or notification; no court, police or biometric system is connected.

This demo does not prove that we have access to real police records, court databases or police infrastructure. Those would require formal institutional authorisation and data-sharing agreements.

## Architecture

```mermaid
flowchart LR
  Browser["React Client (SPA)"] -- "HTTPS / same-origin /api\n(httpOnly cookie)" --> Server["Express 4 API Server"]
  Server -- "Mongoose (TLS)" --> Mongo[("MongoDB Atlas M0")]
  Server -- "X-API-Key (server-only)" --> LagID["LagID Sandbox API"]
```

### MongoDB collections

| Logical collection (`Mongoose`) | Model | Purpose | What is stored |
| :--- | :--- | :--- | :--- |
| `users` | `User` | Demo authentication & RBAC | `username`, bcrypt `passwordHash`, `displayName`, `division`, `role` (`officer` \| `supervisor`) |
| `cases` | `Case` | Synthetic cross-division case records | `lagId` reference only, `caseRef` (`SYN-...`), `originDivision`, `allegedOffence`, `status`, `summary`, `timeline[]`, `synthetic: true` |
| `handoverRequests` (`handoverrequests`) | `HandoverRequest` | Cross-division handover requests | `caseId`, `caseRef`, `lagId`, `fromDivision`, `toDivision`, `requestedBy`, `requestedByUsername`, `reason`, `status` |
| `auditLogs` (`auditlogs`) | `AuditLog` | Append-only tamper-evident audit trail | `seq`, `actor`, `actorDivision`, `action`, `lagId`, `purpose`, `outcome`, `timestamp`, `prevHash`, `hash` |

## Security and privacy design decisions

- **API key server-side only:** `LAG_API_KEY` is read only on the server via a dedicated getter in `server/src/config/env.ts` and is never exposed to client bundles, responses, or logs.
- **Two deliberate identity projections:** Search and records receive only the public identity fields (`lagId`, names, date of birth, image URL, verification status) plus a server-computed `linkedCaseCount`. The identity review screen receives the live profile fields needed to verify a person, explicitly excluding government identifier numbers and the image URL. No profile is ever written to MongoDB or the audit log.
- **Live, uncached details view:** `POST /api/identity/details` always calls the sandbox live, is never cached, is visible only to the signed-in officer, and is audited as `identity_details_viewed` before the response is sent.
- **No identity PII in MongoDB or audit logs:** Neither `cases`, `handoverRequests`, nor `auditLogs` store citizen names, dates of birth, photos, or contact details—only the `lagId` identifier. Handover reasons are stored only in `handoverRequests` and never in `auditLogs`. Audit entries for identity review record only the outcome (`details_loaded`, `not_found`, `service_error`, `invalid_id`).
- **Short in-memory cache only:** Search/record identity lookups use an in-memory TTL cache (3 minutes, max 200 entries) rather than persisting LagID profile data to disk or MongoDB. The details view bypasses the cache entirely.
- **Fail-closed audit logging:** `appendAudit()` must succeed before search results, case records, handover confirmations, or chain verifications are returned. If audit persistence fails, the server rolls back where applicable and returns `500 AUDIT_UNAVAILABLE`.
- **Hash-chained audit with verification:** Each `AuditLog` entry hashes `[seq, actor, actorDivision, action, lagId, purpose, outcome, timestampISO, prevHash]` with SHA-256 from a 64-zero genesis `prevHash`. Supervisors (and the `npm run audit:verify` CLI) recompute the entire chain to detect tampering.
- **Role-based audit visibility:** Server-side scoping restricts officers to `scope: "own"` (`actor === req.user.username`) and reserves full cross-user logs and `POST /api/audit/verify` (`403 FORBIDDEN` for officers) to supervisors.
- **Purpose capture on every search:** `POST /api/search`, `POST /api/records`, and `POST /api/identity/details` require a validated purpose (`active_investigation`, `case_follow_up`, `cross_division_coordination`, `records_verification`) recorded in the audit log.
- **Rate limiting & `httpOnly` session cookies:** `/api/auth/login` (20 req / 15 min) and `/api/*` (100 req / min) are rate-limited; JWT sessions ride in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) with single-origin serving and `helmet` CSP headers.
- **Neutral procedural language:** Offences are rendered as `Alleged: ...`, synthetic case numbers begin with `SYN-`, and zero-case results open a dedicated **Civilian** page that states only *"No matching record found in connected sources as of ..."*. A LagID is presented as an identity pointer, never as proof of an offence, and status labels describe procedural stage only. Every records screen carries the footnote: *"A LagID is an identity pointer, not proof that a person has committed an offence. Arrest is not conviction. Status labels describe procedural stage only. No outcome or finding of guilt is shown here."*
- **Mandatory synthetic-data banner:** Every screen shows the sticky notice **"SYNTHETIC DATA: demo only, no real police records"**.

## Tech stack and project layout

- **Frontend (`/client`):** React 19, TypeScript (strict), Vite 7, Tailwind CSS v4.
- **Backend (`/server`):** Node.js (>=20), Express 4, TypeScript (strict), Mongoose 8, Zod, Helmet, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`.
- **Database & Hosting:** MongoDB Atlas M0 (free cluster) + Render free Node web service (single-origin deployment via `render.yaml`).

```text
.
├── client/                  # React + TypeScript + Tailwind v4 SPA
│   └── src/
│       ├── components/      # LoginScreen, SearchScreen, IdentityVerificationScreen, RecordsScreen, RequestsScreen, AuditScreen, shared UI primitives
│       ├── utils/           # Formatting & label helpers
│       ├── api.ts           # Typed fetch wrapper (/api/*)
│       └── App.tsx          # Session bootstrap, cold-start notice, navigation
├── server/                  # Express 4 + Mongoose API & CLI scripts
│   ├── scripts/             # seed.ts, seed-users.ts, smoke.ts, check-api.ts, verify-audit.ts, tamper-demo.ts
│   └── src/
│       ├── config/env.ts    # Zod environment validation & secret getters
│       ├── lib/             # lagIdClient.ts, audit.ts, lagId.ts, ttlCache.ts, errors.ts
│       ├── middleware/      # JWT cookie auth & role guard
│       ├── models/          # User, Case, HandoverRequest, AuditLog
│       └── routes/          # health, auth, search, identityDetails, records, handovers, audit, demo
├── render.yaml              # Render free-tier single-service Blueprint
├── NOTES.md                 # Sandbox discrepancies & engineering decisions
├── FEEDBACK_SUMMARY.md      # Structured LagID platform feedback
└── SUBMISSION.md            # Hackathon submission copy
```

## Run locally

1. Copy `server/.env.example` to `server/.env` and fill in `MONGODB_URI`, `LAG_API_KEY`, `JWT_SECRET` (minimum 32 characters), and `DEMO_USER_PASSWORD` (minimum 8 characters):
   ```bash
   cp server/.env.example server/.env
   ```
2. Install dependencies (including `devDependencies` such as TypeScript and Vite needed to build):
   ```bash
   npm install --include=dev
   npm run install:all
   ```
3. Seed the synthetic demo case records and fictional officer accounts into MongoDB:
   ```bash
   npm run seed:all
   ```
   *(Optional: verify LagID sandbox connectivity with `npm --prefix server run smoke`.)*
4. **Development mode** (starts Express on `http://localhost:4000` and Vite on `http://localhost:5173` with `/api` proxying):
   ```bash
   npm run dev
   ```
   **Single-origin production mode locally** (compiles `client/dist` and `server/dist` and serves everything on `http://localhost:4000`):
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```
5. With the server running, execute the 35-check API & audit verification suite:
   ```bash
   npm run check:api
   npm run audit:verify
   ```

## Deploy (Render + MongoDB Atlas)

1. **MongoDB Atlas M0:** Create a free M0 cluster, create a database user, and under **Network Access** add `0.0.0.0/0` (Render free web services use dynamic outbound IPs). Copy the `mongodb+srv://...` connection string.
2. **Create Render service from Blueprint:** Push this repository to GitHub, open the Render Dashboard -> **New +** -> **Blueprint**, and select the repository (`render.yaml` configures `npm install --include=dev && npm run install:all && npm run build`, `npm start`, and `/api/health`).
3. **Set the five secret environment variables in Render:** When prompted (`sync: false` in `render.yaml`), enter values for:
   - `MONGODB_URI`
   - `LAG_API_KEY`
   - `LAG_API_BASE_URL` (e.g. `https://hackathon-api.dev.identikosharedsolutions.com`)
   - `JWT_SECRET` (32+ random characters)
   - `DEMO_USER_PASSWORD` (8+ characters, matching what you seed)
4. **First deploy:** Wait for Render to finish building and report the service healthy at `/api/health`.
5. **Seed the Atlas cluster from your local machine** (the web service intentionally does not auto-seed on startup; ensure local `server/.env` points to the same `MONGODB_URI` and `DEMO_USER_PASSWORD`):
   ```bash
   npm run seed:all
   ```
6. **Run the 35-check verification suite against the live Render URL** (uses `API_BASE_URL` for HTTP calls and local `server/.env` for MongoDB assertions and `DEMO_USER_PASSWORD`):
   ```bash
   API_BASE_URL=https://<your-app>.onrender.com npm run check:api
   ```

## Deploy (Vercel Services + MongoDB Atlas)

`vercel.json` configures the repository as a single multi-service Vercel project (`client` on Vite + `server` on Express) sharing one domain, where `/api` and `/api/*` route to `server` and all other paths route to `client`.

1. **MongoDB Atlas Network Access:** Ensure `0.0.0.0/0` is allowed under **Network Access** so Vercel Functions can reach the cluster.
2. **Import repository in Vercel:** Create a new Vercel project from the repository root (`vercel.json` is detected automatically).
3. **Configure Project Environment Variables:** Add the required backend secrets in the Vercel Dashboard (shared across Preview/Production as needed):
   - `MONGODB_URI`
   - `LAG_API_KEY`
   - `LAG_API_BASE_URL` (optional; defaults to `https://hackathon-api.dev.identikosharedsolutions.com`)
   - `JWT_SECRET` (32+ random characters)
   *(Because `client` and `server` share the same Vercel deployment origin, `CLIENT_ORIGIN` is not required on Vercel.)*
4. **Local multi-service preview (optional):** Run `vercel dev -L` from the repo root (reads local `server/.env` automatically).
5. **Verify the live Vercel deployment:**
   ```bash
   API_BASE_URL=https://<your-project>.vercel.app npm run check:api
   ```

## Demo accounts

All fictional demo accounts share the password set in `server/.env` (`DEMO_USER_PASSWORD`):

| Username | Display name | Division | Role |
| :--- | :--- | :--- | :--- |
| `officer.ikeja` | Officer Adeyemi | Ikeja Division | `officer` |
| `officer.yaba` | Officer Eze | Yaba Division | `officer` |
| `officer.lekki` | Officer Bello | Lekki Division | `officer` |
| `supervisor.yaba` | Supervisor Okon | Yaba Division | `supervisor` |

## Demo test IDs

| Scenario | LagIDs |
| :--- | :--- |
| Suspect — 3 linked cases | `LAG100001` |
| Suspect — 2 linked cases | `LAG100002`, `LAG100005`, `LAG100021`, `LAG100023` |
| Suspect — 1 linked case | `LAG100003`, `LAG100015`, `LAG100022`, `LAG100025`, `LAG100027` |
| Civilian — no linked case records | `LAG100004`, `LAG100006`, `LAG100007`, `LAG100008`, `LAG100009`, `LAG100011`, `LAG100012`, `LAG100013`, `LAG100014`, `LAG100024` |
| Does not exist (`404`) | `LAG100010`, `LAG100020` |

`LAG100005`, `LAG100015`, and `LAG100025` have `verification_status: false` and still require the acknowledgement gate even though they appear as **Suspect** because they have linked cases. The demo seeds 16 synthetic cases and 10 civilian IDs with zero cases.

## Demo script (about 3 minutes)

1. Sign in as `officer.yaba`.
2. Search `LAG100001` with a purpose, confirm the identity, and show the 3 cases across 3 divisions along with the combined timeline.
3. Click **New search** and search `LAG100004` to open the civilian page: **Civilian** status, no linked case records, and the full identity profile. Then search `LAG100005` to show a **Suspect** identity whose `verification_status` is not confirmed and its two linked records.
4. Return to `LAG100001` records and click **Request handover** on the Ikeja Division case (`SYN-IKJ-2026-0001`), enter a reason (10–300 characters), and submit.
5. Open **My requests** in the navigation bar to show the submitted handover request.
6. Sign out, sign in as `supervisor.yaba`, open **Audit**, review the activity entries across officers, and press **Verify chain** (reports valid).
7. In a local terminal (`NODE_ENV` must not be `production`), run the tamper demo commands against an existing entry `#` from the table, press **Verify chain** to show the broken-chain alert, then restore and verify again:
   ```bash
   npm run audit:tamper -- --seq <n> --yes
   npm run audit:tamper -- --restore
   ```

## Limitations and what production would require

- **Legal authority & governance:** Statutory authority, formal institutional mandates, and inter-agency data-sharing agreements before connecting any real investigative records.
- **Enterprise authentication & access control:** Institutional SSO, hardware-backed MFA, fine-grained warrant/assignment checks, and automated session revocation instead of shared demo credentials.
- **Authoritative system integrations:** Certified integrations with official police registries, court case-management systems, and real handover approval/notification workflows.
- **Data lifecycle & redress:** Statutory retention schedules, citizen/judicial correction workflows, and immutable off-host audit replication (WORM/append-only log shipping rather than a single MongoDB collection and in-process mutex).
- **Independent security assurance:** Penetration testing, formal privacy impact assessment, and dedicated infrastructure without free-tier cold starts.

## Known issues / feedback on the LagID platform

See [`FEEDBACK_SUMMARY.md`](./FEEDBACK_SUMMARY.md) for a structured summary of documentation mismatches and sandbox API observations encountered while building this demo.
