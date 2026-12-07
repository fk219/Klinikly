# Klinikly — case study

**Live:** [klinikly.furqankhan.dev](https://klinikly.furqankhan.dev) · **Hospital portal:** [klinikly-admin.furqankhan.dev](https://klinikly-admin.furqankhan.dev) · **Source:** [github.com/fk219/Klinikly](https://github.com/fk219/Klinikly) · **CI:** [ci.yml](https://github.com/fk219/Klinikly/actions/workflows/ci.yml)

![Architecture](architecture.svg)

| Proof | Where |
|---|---|
| Live patient site | https://klinikly.furqankhan.dev |
| Live hospital portal | https://klinikly-admin.furqankhan.dev |
| Demo patient | `patient@klinikly.example` / `Patient123!` |
| Demo hospital admin | `admin@city-care-hospital.example.com` / `Admin123!` |
| Tests | 34 API tests + 1 Playwright booking flow; `cd apps/api && npm test` |
| CI | https://github.com/fk219/Klinikly/actions/workflows/ci.yml |

## Problem

A hospital group needs a patient booking flow and a tenant-scoped admin portal. Patients should see real availability, book a slot, cancel, reschedule, or join a waitlist. Each hospital administrator must see only their own hospital's doctors, schedules, appointments, and audit trail. Two patients can try to book the same slot at the same time, and a client can retry a booking after a timeout.

## Constraints

- One API, two separate static frontends: patient web and hospital portal.
- Every read and write must be hospital-scoped; tenant isolation cannot depend on the UI.
- Slots come from weekly availability rules and must remain claimable under concurrency.
- Appointment notifications need retries and an audit trail.
- Access tokens are short-lived; refresh tokens rotate.
- The deployment is a free-tier Render API and Vercel static apps.

## Architecture

- **Slot generation:** weekly `AvailabilityRule` rows generate concrete `AvailabilitySlot` rows ahead of time.
- **Booking:** booking does not create a slot; it atomically changes an existing slot from `available` to `booked` with a conditional update.
- **Database guard:** a partial unique index on `(doctorId, slotStartAt)` for scheduled appointments rejects a second booking even if application code races.
- **Idempotency:** a unique partial index on `(patientUserId, idempotencyKey)` returns the original appointment for a retried request.
- **Tenancy:** admin middleware verifies the JWT, checks the `hospital_admin` role, resolves the `HospitalAdmin` mapping, and adds `hospitalId` to every query and write.
- **Reschedule:** reserve the new slot, move the appointment with an optimistic guard, release the old slot in a transaction where supported.
- **Waitlist:** cancellation offers the slot to the earliest matching waiting entry with an expiry; accepting claims the offered slot.
- **Notifications:** booking, cancellation, reschedule, and waitlist events enqueue an `OutboxMessage` with a dedupe key; a worker retries with backoff.
- **Audit:** booking, cancellation, and completion append an `AuditLog` entry scoped to the hospital.

## Failure handling

1. **Concurrent booking:** conditional slot claim + unique partial index; the loser gets a conflict, not a double booking.
2. **Client retry:** the idempotency key returns the winner instead of claiming another slot.
3. **Reschedule race:** optimistic guard on the old start time, with explicit release of the new reservation if the move fails.
4. **Refresh-token reuse:** refresh tokens are hashed, rotated atomically, and rejected on reuse.
5. **Notification failure:** outbox retries with exponential backoff; the message remains inspectable.
6. **Database outage:** `/health/ready` returns 503 and the admin UI shows the real error state.

## Tests and evidence

- **34 API tests across 9 files**, including concurrent booking, reschedule races, tenant scoping, refresh rotation, waitlist conversion, outbox retry, and readiness.
- **1 Playwright booking flow** in CI.
- `npm test` in `apps/api/`; `npm run build` and `npm run lint` at the repo root.

## Trade-offs

- **Pre-generated slots** make reads simple and booking atomic, but generation must run ahead of demand and clean up old rows.
- **Separate patient and admin apps** keep each bundle small, but they duplicate some design and auth plumbing.
- **MongoDB transactions only where supported.** Standalone test databases fall back to conditional writes, which is documented rather than hidden.
- **Waitlist offers expire.** This avoids indefinitely reserving a slot for a patient who never responds, at the cost of a second cancellation.
- **No payments or insurance.** The platform stops at the appointment; that is a product boundary, not an oversight.

## What I would change next

- Add booking-write rate limits and alerting on outbox age (write limit added in this pass).
- Add structured metrics for slot-generation lag, booking conflicts, and notification latency.
- Add calendar sync and SMS delivery behind a real provider.
- Add a load test for 30-day slot generation and concurrent booking spikes.
- Add per-hospital branding without duplicating the frontend bundle.

## Review path

Use the [90-second walkthrough](walkthrough.md) and the [security and performance pass](security-performance.md).
