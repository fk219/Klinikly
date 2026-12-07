# Klinikly — 90-second walkthrough

**Demo patient:** `patient@klinikly.example` / `Patient123!`  
**Demo hospital admin:** `admin@city-care-hospital.example.com` / `Admin123!`

Open the [patient site](https://klinikly.furqankhan.dev) and the [hospital portal](https://klinikly-admin.furqankhan.dev) beforehand so the free-tier API is awake. If a dashboard shows an empty tenant after a long idle, sign out and sign in once.

| Time | What to show | What to say |
|---|---|---|
| 0:00–0:10 | Patient home | “Two frontends, one API, one tenant-scoped database. This is the patient side; the hospital portal is a separate build.” |
| 0:10–0:25 | Doctor search → profile | “Availability is generated from weekly rules into concrete, claimable slot rows. Nothing is invented in the UI.” |
| 0:25–0:40 | Book a slot | “Booking atomically moves the slot from available to booked. A partial unique index is the final guard if two requests race.” |
| 0:40–0:50 | Appointments → cancel | “Cancellation releases the slot and offers it to the earliest matching waitlist entry. The offer expires.” |
| 0:50–1:05 | Hospital portal dashboard | “The admin sees only this hospital. The middleware resolves the administrator's hospital mapping, and every query carries that hospital id.” |
| 1:05–1:20 | Availability + appointments | “Weekly rules generate slots; the admin can block, generate, cancel, or complete. The audit trail records who changed what.” |
| 1:20–1:30 | Close | “The hard part is the concurrency and tenant boundary: two patients, two hospitals, one slot.” |

## If asked for the hardest part

Reschedule. It touches three records — the new slot, the old slot, and the appointment — and two admins can move the same appointment at once. The implementation reserves the new slot, moves the appointment with a guard on the old start time, and releases the old slot only after the move wins. The test suite includes a two-move race.
