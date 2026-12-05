# Klinikly Architecture

## System shape

```
Patient web (Vite/React)          Hospital portal (Vite/React)
        |                                    |
        |  Bearer access token               |
        |  httpOnly refresh cookie           |
        +----------------+-------------------+
                         |
                    Express API
          |              |               |
       auth           booking          admin
          |              |               |
          +--------------+---------------+
                         |
                      MongoDB
   users, refresh tokens, hospitals, hospital admins,
   doctors, availability rules, slots, appointments,
   audit logs
```

Both frontends are separate static builds. They call one API. The API owns every rule that matters: role checks, hospital scoping, slot generation, booking, cancellation, completion, and audit.

## Core decisions

### A slot is a claimable row

Availability is generated ahead of time from a weekly `AvailabilityRule`. Booking does not create a slot; it atomically changes an existing slot from `available` to `booked` with a conditional `findOneAndUpdate`.

### The database is the final guard

The appointment collection has a unique partial index on `(doctorId, slotStartAt)` for appointments with status `scheduled`. Even if application code races, MongoDB rejects a second scheduled appointment for the same doctor/time.

### A booking key makes the client retry safe

A patient may send an `idempotencyKey` with a booking. The appointment collection has a unique partial index on `(patientUserId, idempotencyKey)`. A repeated request returns the original appointment instead of claiming a second slot. If two requests race, the loser waits briefly for the winner's row and returns it. A key reused with a different slot still returns the original appointment; the key identifies the booking attempt, not the slot.

### Reschedule reserves, moves, then releases

Reschedule reserves the new slot, moves the appointment with an optimistic guard on the old start time, and releases the old slot inside a MongoDB transaction when the deployment supports one. A standalone test database falls back to conditional writes and explicitly releases the new reservation if the move fails.

### Waitlist offers are time-limited

A waiting entry is unique per doctor/patient while active. On cancellation, the earliest waiting entry whose preferred window matches the slot is marked `offered`, with `offerExpiresAt`. Accepting the offer claims the offered slot and creates a normal appointment. Expired offers must wait for the next cancellation.

### Outbox, not an inline email call

Booking, cancellation, reschedule, and waitlist offers enqueue an `OutboxMessage` with a dedupe key. A worker drains due messages, retries with backoff, and records attempts and the last error. `OUTBOX_MODE=resend` sends email through Resend; `SMS_MODE=webhook` sends SMS through a configured gateway, with the log adapter as the local fallback.

### Tenant isolation is enforced twice

The admin middleware verifies the JWT, checks the `hospital_admin` role, and resolves the administrator's `HospitalAdmin` mapping. Every admin query and write includes that `hospitalId`. Cross-hospital reads and writes are covered by tests.

### Refresh tokens rotate

Refresh tokens are random, sent as an httpOnly cookie, stored as SHA-256 hashes, revoked atomically on refresh, and rejected on reuse.

### Audit is scoped and append-only

Booking, cancellation, and completion append an `AuditLog` entry carrying hospital, actor, action, entity, and safe metadata. Hospital admins can read only their own hospital's audit trail. Audit writes are best-effort; failures are logged with the entity id for repair.

## Data model

| Collection | Purpose | Key indexes |
|---|---|---|
| `users` | Patients and hospital administrators | email unique, role |
| `refreshtokens` | Rotating refresh sessions | token hash unique, user + expiry |
| `hospitals` | Tenant boundary | slug unique |
| `hospitaladmins` | User-to-hospital mapping | user unique, hospital |
| `doctors` | Hospital-scoped specialists | hospital + active |
| `availabilityrules` | Weekly schedule windows | doctor + weekday |
| `availabilityslots` | Concrete claimable times | doctor + start unique |
| `appointments` | Booked visits | hospital, patient, doctor + start, partial unique scheduled, patient + idempotency key |
| `waitlistentries` | Waiting, offered, converted, expired | doctor + status + created, active doctor/patient unique |
| `outboxmessages` | Durable notification intent | dedupe key unique, status + availableAt |
| `auditlogs` | Append-only admin/patient actions | hospital + created, entity + created |

## Booking sequence

1. Authenticate the patient and validate the request.
2. If an idempotency key is present, return the existing appointment for that patient/key.
3. Resolve the active doctor.
4. Atomically claim the slot (`available → booked`).
5. Create the scheduled appointment with the key; on a duplicate key, release the slot and return the winner.
6. If appointment creation fails, release the slot.
7. Append the audit entry and enqueue the confirmation in the outbox.
8. Return the appointment.

Cancellation changes the status, releases the slot, writes the audit entry, enqueues a cancellation message, then tries to offer the slot to the earliest matching waitlist entry. Reschedule reserves the new slot, moves the appointment with an optimistic guard, releases the old slot, audits, and enqueues a message. Accepting a waitlist offer claims the offered slot and creates a normal appointment.

## What is intentionally not here

- Payments and insurance.
- SMS delivery through a configured webhook; without one, SMS stays a log entry. Email is delivered through Resend.
- Calendar sync.
- Multi-region deployment.

These are documented limits, not hidden omissions.
