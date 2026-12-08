# Hyperframes Composition Brief: Klinikly

## Objective
Create a short launch-style brag video for Klinikly with voiceover and captions.

## Output
- Composition directory: `E:\FKodeLabs\Portfolio Projects\Klinikly\brag-output\composition\`
- Rendered video: `E:\FKodeLabs\Portfolio Projects\Klinikly\brag-output\brag.mp4`
- Format: landscape — 1920×1080
- Duration: 20s (flex to the generated VO duration; never past 25s)

## Source Material
- Project root: `E:\FKodeLabs\Portfolio Projects\Klinikly`
- Primary files read: `apps/web/index.html`, `apps/web/src/index.css`, `apps/web/src/components/home/HomePage.tsx`, `apps/web/src/components/booking/BookingPage.tsx`, `apps/api/src/db/models/*.ts`, `README.md`, `docs/case-study.md`
- Product name: Klinikly
- Tagline / strongest claim: "Care, scheduled." — "a slot that can only be booked once, at the database level"
- Key UI or visual moment to recreate: the booking rail — doctor card + generated slot chips + a claim flip; then the two-cursor race for one slot
- Copy that must appear verbatim:
  - "Care,"
  - "Care, scheduled."
  - "CONFIRMED" / "ALREADY CLAIMED · HTTP 409"
  - "Compare specialists, see availability read straight from the hospital schedule"

## Creative Direction
- Tone preset: polished
- Creative direction: quiet premium healthcare product film
- Interpretation: restraint everywhere; the one energetic beat is the race resolution
- Angle: the database is the booking authority — the UI is honest about what the schedule says
- Hook: "Care," on pine
- Outro / punchline: "Klinikly. Care, scheduled."
- Avoid:
  - Generic SaaS language
  - Abstract filler visuals
  - Unrelated visual redesign

## Visual Identity
- Background: #f2f4f0 (light scenes) / #1f4d43 (pine scenes 1 & 5)
- Text: #10201c on light; #f2f4f0 on pine
- Accent: #c26a4a (coral) for denial, #1f4d43 (pine) for confirmation; sage #dce5dd for card surfaces
- Display font: Playfair Display (bundled; stands in for Newsreader)
- Body font: Inter (bundled; stands in for Public Sans); mono: IBM Plex Mono
- Visual references from the project: eyebrow kickers in mono uppercase with wide tracking; hairline borders rgba(16,32,28,.14); quiet card surfaces #ffffff

## Storyboard
Use the storyboard in `brag-plan.md` as the creative contract.

Scene summary:
1. Hook — 3.0s — "Care," on pine; coral dot pops
2. The booking rail — 5.0s — doctor card, three slot chips arrive one by one, cursor claims 09:30
3. The race — 6.0s — two cursors for one chip; A wins "CONFIRMED", B gets "ALREADY CLAIMED · HTTP 409"
4. Trust strip — 3.5s — three mono lines arrive one by one
5. Outro — 2.5s — "Klinikly." / "Care, scheduled." on pine

## Audio
- Audio role: warm professional bed under calm narration
- Audio arc: fade in → low bed → dip at the resolution → fade out on the outro
- Music: `assets/music/happy-beats-business-moves-vol-10-by-ende-dot-app.mp3`
- Music treatment: volume ~0.25, duck to ~0.12 under VO, fade out over the last 2s
- Music cue guidance: detect at composition via `npx hyperframes beats`; lock the cursor-A landing and the outro logo to strong cues within ±0.15s (1–2 locks total)
- Audio-reactive treatment: none
- Audio-coupled moments:
  - Scene 2 — cursor click on chip 09:30 (soft click)
  - Scene 2 — chip arrivals (soft ticks)
  - Scene 3 — cursor A landing (click), cursor B denial (short denial tick)
  - Scene 4 — three mono ticks, one per trust line
  - Scene 5 — low logo landing
- SFX selection guidance: soft, low-frequency, professional; no high-frequency shimmer
- SFX analysis guidance: use the brag skill's `assets/sfx/sfx-analysis.md`; prefer low high-frequency-risk files
- Exact SFX choice: Hyperframes chooses filenames, timestamps, density, volume from the implemented animation
- Audio files: copy the chosen music into `composition/assets/music/`; VO lives at `composition/assets/voiceover.wav`

## Voiceover
- Enabled (user asked). Voice `af_heart`, generated via `npx hyperframes tts`
- Script in `brag-plan.md` § Voiceover script; output `composition/assets/voiceover.wav`
- Music ducks to 0.12–0.15 under VO; scene durations flex to the WAV duration, never past 25s

## Captions
- Overlay drops, bottom-left, lane above scenes: five short caption lines synced to the VO lines (text in `brag-plan.md` § Captions)
- Never reserve a bottom band; captions sit over scene backgrounds with a soft scrim pill

## Hyperframes Instructions
Load `hyperframes` (composition contract + `data-*` timing, motion, look), `hyperframes-registry`, `hyperframes-cli`, `media-use`.

Requirements:
- Show at least one real UI recreation from the source project (the booking rail)
- Keep all text readable; honor reading-time floors
- 15–25s total; flex to VO
- Include the music/SFX layer; duck under VO
- Beat-sync: 1–2 strong-cue locks (±0.15s, marked `// beat-locked`); sequential ticks/clicks snap to beats (±0.10s, marked `// beat-grid`) unless natural timing reads better
- No audio-reactive visuals (documented choice)
- Run `hyperframes check` before render — fix every error including contrast
- Keep creation and rendering local
