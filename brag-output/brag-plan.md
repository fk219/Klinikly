# Brag Plan: Klinikly

## What is this app?
A multi-tenant hospital appointment platform: patients compare specialists, see availability generated from real hospital schedules, and claim a slot that can only be booked once — enforced at the database level.

## The angle
The signature is the race. Two patients can want the same 09:30 slot; the database decides, exactly one wins, the other gets a 409. Everything else (tenant-scoped admin, rotating sessions, audit trail) supports that one guarantee.

## Hook (first 2-3 seconds)
The word "Care," in huge Newsreader-style serif on pine — comma included. It reads like a sentence waiting for its ending, which arrives at the outro ("Care, scheduled.").

## Key moments (the middle)
- The booking rail: a doctor card (Dr. Sarah Johnson · Cardiology) with generated slot chips 09:00 / 09:30 / 10:00 — one chip gets clicked and flips to claimed.
- The race: two cursors converge on the same 09:30 chip; one lands a pine "CONFIRMED", the other gets a coral "ALREADY CLAIMED — 409".
- The trust strip: "Hospital-scoped admin" / "Rotating refresh sessions" / "Every change audited" arriving one by one.

## Outro / punchline
"Klinikly." then "Care, scheduled." — the comma from the hook finally getting its second half.

## User flow worth showing
Patient: specialist list → doctor detail with calendar → claim slot → confirmation. Centerpiece is the claim.

## Voiceover script (caption text mirrors these, shortened)
1. "Most booking forms ask. Klinikly reads the hospital schedule — real slots, real doctors." (~4.5s)
2. "Compare specialists. Claim a time." (~2.5s)
3. "Two patients, one slot? The database decides — exactly one wins." (~4.5s)
4. "Hospital-scoped. Session-rotated. Audited." (~3s)
5. "Klinikly. Care, scheduled." (~2.5s)

## Tone
- Preset: polished
- Creative direction: quiet premium healthcare product film
- Interpretation: fewer scenes, longer holds, restrained motion; confidence from the data model, not from energy.

## Format: landscape — 1920×1080
## Duration: 20s

## Visual identity (from the project)
- Background: #f2f4f0 (canvas); scene 1 + outro invert to pine #1f4d43 with canvas text
- Accent: #c26a4a (coral) for the "one winner" moment; pine #1f4d43 for confirmation
- Text: #10201c (ink)
- Display font: Playfair Display (stand-in for the project's Newsreader serif)
- Body font: Inter (stand-in for Public Sans); mono accents IBM Plex Mono
- Strongest visual element: the slot chip flipping from available to booked

## Share copy (draft)
Klinikly: care, scheduled. Real availability from hospital schedules, and every slot claimed exactly once — at the database level.

## Audio direction
- Role: warm professional bed under a calm narration
- Music: happy-beats-business-moves-vol-10 (short, understated) at low volume
- Music treatment: fade in 0.5s, duck to ~0.12 under VO, fade out over the outro
- Music cue guidance: preset unavailable for vol-10 timing detail; detect at composition via `npx hyperframes beats`
- Audio-reactive treatment: none — restraint fits polished healthcare
- SFX posture: sparse; soft click on slot claim, subtle tick per trust strip line, low logo landing
- Audio-coupled moments: cursor click on chip (soft click), trust lines (3 ticks), outro logo (low landing)
- Restraint rule: no swelling drama; the video must feel like a calm system that already works

## Captions
Overlay drops bottom-left, synced to the five VO lines:
1. "Real availability. Not request forms."
2. "Claim a slot."
3. "Exactly one booking wins."
4. "Scoped · Rotated · Audited"
5. "Care, scheduled."

## Storyboard

### Scene 1 — Hook — 3.0s
Pine field. "Care," enters with a soft blur-to-sharp; coral period dot pops after. VO 1 starts. Caption 1 drops at 1.2s.
Sequential/interaction: none
Audio intent: calm, established, confident
Audio-coupled idea: none
Music: low warm bed, fading in
Transition mood: soft → Scene 2

### Scene 2 — The booking rail — 5.0s
Canvas field. Doctor card slides in (name, specialty, fee). Three slot chips arrive one by one (09:00 / 09:30 / 10:00). A cursor moves to 09:30 and clicks; the chip flips to a pine "CLAIMED · 09:30" with a soft click. VO 2. Caption 2 drops at ~5.5s.
Sequential/interaction: yes — three chips arrive one by one; cursor click claims one
Audio intent: light forward motion
Audio-coupled idea: chip arrivals tick; click lands with the chip flip
Music: continues low
Transition mood: clean → Scene 3

### Scene 3 — The race — 6.0s
Canvas field. The same 09:30 chip centered. Two labeled cursors (A / B) race in from opposite corners toward the chip. Cursor A lands first: the chip flips to pine "CONFIRMED · 09:30 — Dr. Sarah Johnson". Cursor B lands a beat later: a coral card drops "ALREADY CLAIMED · HTTP 409". Hold the beat. VO 3. Caption 3 at ~9s.
Sequential/interaction: yes — two cursors, two outcomes
Audio intent: one beat of tension, then resolution
Audio-coupled idea: cursor A click; short denial tick for cursor B
Music: dips slightly under the resolution
Transition mood: clean → Scene 4

### Scene 4 — Trust strip — 3.5s
Canvas field, quiet. Three lines arrive one by one, each with a small mono tick: "HOSPITAL-SCOPED ADMIN" / "ROTATING REFRESH SESSIONS" / "EVERY CHANGE AUDITED". VO 4. Caption 4 at ~15s.
Sequential/interaction: yes — three lines, one by one
Audio intent: steady, factual
Audio-coupled idea: tick per line
Music: low
Transition mood: soft → Scene 5

### Scene 5 — Outro — 2.5s
Pine field. "Klinikly." lands; "Care, scheduled." follows beneath in italic serif. Coral dot pops. VO 5. Caption 5.
Sequential/interaction: none
Audio intent: resolution
Audio-coupled idea: low logo landing
Music: fades out
Transition mood: —

**Music mood for this video:** understated, professional
**Audio summary:** calm bed under a calm narration, three restrained accents, fade out on the word "scheduled."
