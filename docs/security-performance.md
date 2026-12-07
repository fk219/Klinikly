# Klinikly — security and performance pass

Scope: patient booking, cancellation, reschedule, waitlist, and hospital-admin access.

## Authentication and authorization

- Short-lived JWT access tokens plus an httpOnly refresh cookie.
- Refresh tokens are random, stored as SHA-256 hashes, rotated atomically, and rejected on reuse.
- Patient routes require a patient session; admin routes require the `hospital_admin` role.
- Admin middleware resolves the administrator's `HospitalAdmin` mapping and adds `hospitalId` to every read and write.
- Cross-hospital reads and writes return 404; this is covered by a dedicated tenant-scoping test.
- Audit entries are append-only and scoped to the hospital.

## Rate limits and input validation

- Auth: 20 requests / 15 minutes per IP.
- Booking, cancellation, reschedule, and waitlist writes: 30 requests / 10 minutes per IP (added in this pass).
- Live check: `POST /auth/login` returns `ratelimit-limit: 20`.
- `trust proxy` is set so the limiter sees the client IP behind Render/Vercel.
- Zod validates every request body, query, and route parameter on the reviewed routes.
- JSON bodies are capped at 1 MB.
- Helmet and a single configured CORS origin list are in place.

**Caveat:** the limiter uses process memory. The demo runs one API instance; if this scaled horizontally, the limiter store should move to Redis or MongoDB so windows are shared.

## Data integrity and indexes

- Unique partial index on `(doctorId, slotStartAt)` for scheduled appointments.
- Unique partial index on `(patientUserId, idempotencyKey)`.
- Unique index on `(doctorId)` for the availability rule.
- Appointment indexes by patient/start, doctor/start, hospital/status, and idempotency key.
- Slot index by doctor/start/status.
- Outbox index by `(status, availableAt, createdAt)`; refresh-token hash unique.
- Audit indexes by hospital/date and entity/date.
- `/health` and `/health/ready` are both present; readiness checks MongoDB.

## Performance

Measured on the live patient home at 1440×900, warm API:

| Metric | Result |
|---|---|
| LCP | 1.1 s |
| DOMContentLoaded | 1.48 s |
| Load | 1.48 s |

Build output:

| Bundle | Size | Gzip |
|---|---|---|
| Patient web | 294.49 kB | 84.61 kB |
| Hospital portal | 287.25 kB | 85.85 kB |

The two frontends are separate static builds, so neither ships the other's screens.

## Cold start

The free-tier API can take up to a minute to wake. `/health/ready` returns 503 until MongoDB is reachable. If the portal loads with an empty tenant after a long idle, sign out and sign in once after the wake; the seeded doctors and appointments then load from the same API.

## Findings

- **Fixed in this pass:** booking writes had no dedicated rate limit; auth did.
- **No tenant-isolation gap found**; the cross-tenant test is part of the suite.
- Readiness returns 503 when the database is unavailable, so the platform can route around a cold or broken instance.
- The in-memory limiter is appropriate for the single-instance demo but should be moved to a shared store before horizontal scaling.
- Next performance step: measure slot-generation time for a full 30-day window and add a booking-conflict metric.

## Verification commands

```bash
cd apps/api && npm test
npm run build && npm run lint
```
