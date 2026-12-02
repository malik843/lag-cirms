# Hackathon Submission

## Project title

LAG-CIRMS Demo: cross-division linked records

## Description

LAG-CIRMS Demo is a web prototype showing how investigative divisions can coordinate case inquiries using a citizen's LagID without exposing unnecessary personal data or sacrificing accountability. In separate divisional desks, an officer handling a new complaint often cannot tell whether related inquiries already exist in other divisions. With LAG-CIRMS Demo, an authenticated officer enters a LagID and selects an operational purpose, reviews a live identity profile, and views synthetic case references (`SYN-...`) and a combined timeline across Ikeja, Yaba, and Lekki divisions. Identities with at least one linked case are labelled **Suspect**, while identities with no linked cases are labelled **Civilian** and open a dedicated no-recorded-case page with the full live profile. The client automatically acknowledges identities whose `verification_status` is not confirmed while the server-side gate and audit outcomes remain in force. Officers can submit a cross-division handover request when another division holds a relevant file, while every login, lookup, identity-detail view, gate block, handover request, and supervisor chain check is recorded in a fail-closed, SHA-256 hash-chained audit log. Every screen carries a sticky synthetic-data banner and the records screens state plainly that a LagID is an identity pointer, not proof of an offence.

## How the project uses the LagID API

All LagID Sandbox API calls execute strictly on the Express server using `X-API-Key` so credentials never reach the browser. During searches and record views, the server calls `GET /api/v1/identity/lag/{id}`, validates the response with Zod, discards non-essential PII, and returns only public fields (`lagId`, `firstName`, `lastName`, `dateOfBirth`, `imageUrl`, `verificationStatus`) plus a server-computed `linkedCaseCount`, caching results in memory for three minutes and handling `404` lookups cleanly. Opening the identity-review screen calls the live profile through the same server boundary, exposed as `POST /api/identity/details`, which returns the fields needed to verify a person while excluding government identifier numbers and the image URL. That call is never cached and is audited as `identity_details_viewed` before the response is sent. The visible **Suspect**/**Civilian** badge is derived from `linkedCaseCount`; identities with `verification_status` of `false` still send `acknowledgeUnverified: true` after the officer confirms, and the server-side gate, audit outcomes, and `409` behaviour are unchanged. `POST /api/v1/identity/lag/batch` validates the seed manifest (10 suspects plus 10 civilians) against live sandbox data, while `GET /api/v1/identity/verify` supports connectivity smoke checks.

## Repository link

`<ADD PUBLIC REPO URL>`

## Loom video

`<ADD LOOM URL>`

## Live demo URL (optional)

`<ADD LIVE URL>`

## Team

`<ADD TEAM MEMBERS AND ROLES>`

## Honest scope statement

Real: LagID identity lookups against the sandbox API; live identity profile lookup; multi-record association by LagID; cross-division presentation; authentication and role checks; the audit log with SHA-256 hash chain and tamper detection; handover requests stored in the database.

Simulated: all police case records (synthetic, clearly labelled SYN-); officers and divisions (demo accounts); handover has no approval or notification; no court, police or biometric system is connected.

This demo does not prove that we have access to real police records, court databases or police infrastructure. Those would require formal institutional authorisation and data-sharing agreements.
