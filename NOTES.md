# NOTES

## API discrepancies

- **Envelope `status` field is a boolean**: The endpoint reference shows `{ message, data, status }` without specifying the type of `status`. Live sandbox responses return `status: true` (boolean) on HTTP 200 rather than a string (`"success"`) or numeric HTTP code (`200`). `lagIdClient.ts` validates this safely with `zod`.
- **Sample LagID format distribution**: Across all 47 sandbox identities returned by `GET /api/v1/identity/verify` (42 with `verification_status: true`, 5 with `verification_status: false`), every ID uses the `LAG\d{6}` format (e.g. `LAG100001`) and zero currently use `LAG-YYYY-NNNN`. All 47 passed `LAG_ID_REGEX = /^(LAG\d{6}|LAG-\d{4}-\d{4})$/` without requiring regex changes.

## Docs problems hit

- **Getting Started guide vs. Endpoint Reference mismatch**: The sandbox "Getting started" guide documents `GET /api/v1/verify?lag_id=...`, a lowercase `x-api-key` header, and NIN / LASRRA lookup endpoints, none of which match the official Endpoint Reference (`GET /api/v1/identity/verify`, `GET /api/v1/identity/lag/{id}`, `POST /api/v1/identity/lag/batch`, and header `X-API-Key`).
- **Ambiguous LagID digit counts**: Documentation shows example formats (`LAG100001` and `LAG-YYYY-NNNN`) without formally specifying exact character/digit length guarantees across all sandbox records.

## Decisions made

- **Repository layout cleanup**: An uncommitted Vite + React + TypeScript template was present at the repository root prior to Phase 1 setup. Rather than deleting those files or leaving duplicate frontend sources at root, the scaffold was relocated into `/client` (preserving tracked `assets/icon.svg` and appending to existing `README.md` and `.gitignore`).
- **Environment key isolation**: `config/env.ts` loads `server/.env` relative to `import.meta.url` so server scripts work regardless of working directory, exports a frozen config object without `LAG_API_KEY`, and exposes `getLagApiKey()` exclusively for `lagIdClient.ts`. Validation failures print only variable names, never values.
- **Strict PII boundary**: `lagIdClient.ts` validates upstream JSON envelopes with `zod` and constructs fresh public-shape objects (`lagId`, `firstName`, `lastName`, `dateOfBirth`, `imageUrl`, `verificationStatus`), dropping all non-public fields before caching or returning.
- **TypeScript compilation layout**: `server/tsconfig.json` includes both `src/` and `scripts/` under strict mode (`rootDir: "."`, `outDir: "dist"`) so `npm run build` type-checks `seed.ts` and `smoke.ts` alongside runtime server code.
