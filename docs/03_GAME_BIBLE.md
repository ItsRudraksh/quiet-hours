# 03 — Game Bible: *QUIET HOURS*

**Genre:** First-Person Psychological / Analog-Acoustic Survival Horror  
**Platform:** Zero-Install Web Browser (WebGPU with automatic WebGL2 fallback; Desktop Pointer Lock + Gamepad)  
**Target Playtime:** 25–35 minutes full run (5-minute Vertical Slice for Milestone 1)  
**Tone:** Adult, suffocating, grounded, bleak, non-redemptive. Zero cheap jump-scare spam.

---

## 1. Concept Selection (3 Candidates Evaluated)

| Concept | Premise | Verdict | Rationale |
|---|---|---|---|
| **A. *QUIET HOURS* (CHOSEN)** | Overnight acoustic-monitoring contractor trapped in a condemned brutalist apartment block; must leave the basement booth between breaker cycles to reset 4th-floor relays while an acoustic Stalker mimics their own voice/footsteps with a 4-second delay. | **SELECTED** | Delivers an unforgettable 30-second spatial-audio cold open, tight risk/reward approach–avoidance loop, ultra-dense indie architecture, and a devastating retroactive complicity twist. |
| **B. *DEAD RECKONING*** | Deep-sea diving-bell hull technician navigating pitch-black silt via active sonar pulses that attract pressure-adapted fauna. | Rejected | Floaty underwater kinematics weaken grounded footstep/door Foley and limit domestic environmental storytelling. |
| **C. *SHIFT 09: COLD STORAGE*** | Overnight automated morgue inventory clerk discovering mislabeled drawers that rearrange when cameras blink. | Rejected | Morgue/corpse tropes risk leaning into cliché gore/shock fatigue rather than intimate psychological dread. |

---

## 2. Core Premise, Setting & Cast

### Setting: *Block 14, Mercer Housing Annex (Condemned)*
A rain-lashed, half-stripped 1970s brutalist residential block scheduled for demolition. Wet concrete, peeling institutional green paint, flickering sodium-vapor hallway tubes, taped-over apartment doors, exposed acoustic conduit pipes, and a cramped basement telemetry booth lined with CRT oscilloscopes and magnetic reel decks. Rendered in a **lo-fi PSX-adjacent brutalist PBR style** (crisp low-res dithered textures, volumetric flashlight dust cone, subtle CRT/VHS lens vignette, pitch-black shadow falloff).

### Protagonist: *Arjun / Operator 04* (Silent in-game, heard only on pre-recorded mic-check tape)
An overnight municipal contractor hired by the demolition authority to log structural acoustic baselines from 11:45 PM to 5:00 AM. Unreliable framing: the player assumes they are an ordinary temp keeping a squatter or anomaly out of the building.

### Antagonist: *The Echo (Unit 4B)*
Never a generic rubber-suit monster. Visually obscured by darkness, doorway silhouettes, and peripheral occlusion—an elongated, stillness-breaking human silhouette with a slightly wrong head tilt and wet, dragging cadence. Mechanically, **it is an acoustic predator**:
- **4-Second Mimicry:** It records and replays fragments of the player's own footsteps, crank-flashlight clicks, and the protagonist's tape-check voice from adjacent rooms or behind closed doors.
- **Sensor-Constrained Micro AI:** It has *no* omniscient GPS. It navigates strictly via sound propagation (footsteps, crank dynamo, door hinges, ragged breath) and a narrow low-light sight cone.

---

## 3. The 30-Second Cold Open (Immediate Dread Architecture)

*Goal: Within 30 seconds of entering gameplay, a typical player feels visceral spatial dread and the instinct to hit Escape—without a single loud jump scare.*

- **00:00–00:04 (Safety & Calibration Splash):** Clean, clinical content-warning & headphone/limiter calibration screen. Player clicks **"BEGIN SHIFT — 23:45"** (engages Pointer Lock & unlocks Web Audio).
- **00:04–00:10 (Mundane Baseline):** Player sits in the cramped basement telemetry booth. Warm CRT amber glow. Steady -24 dB electrical hum + rain on street grating. A prompt instructs: `[E] Log Shift Check-In on Tape Deck`.
- **00:10–00:16 (The Mundane Routine):** Pressing `[E]` plays the protagonist's calm, recorded check-in voice on the reel deck: *"Operator 04. Floor four relays online. Building empty."* The CRT oscilloscope traces the waveform.
- **00:16–00:20 (Wrong Silence):** The basement hum and rain **hard-cut to near-silence** (leaving only -42 dB room tone). The oscilloscope for **MIC 04B** spikes—not from static, from slow, wet breathing.
- **00:20–00:26 (Spatial Violation):** Through binaural HRTF, directly behind the player's *right shoulder* (outside the booth's frosted-glass stairwell door), a slightly pitch-shifted, breathless mimicry whispers: *"...building empty."*
- **00:26–00:30 (The Unanswered Threat):** The booth doorknob slowly depresses 45 degrees, pauses for two agonizing seconds, and releases silently. The CRT flashes: `RELAY 4B PHASE DRIFT — BREAKER TRIP IN 01:30`. Player now has full movement control. **Zero scream. Zero flash. Pure cold sweat.**

---

## 4. Retention Paradox: Approach–Avoidance Mastery Loop

Why do challenge-seekers push past the urge to quit? Because every tool is a **fair, readable risk/reward trade-off** with an escalating mastery ceiling:

1. **The Core Tension (Forced Exposure):** The basement booth feels safe, but every 90 seconds a 4th-floor acoustic relay drifts out of phase. Ignoring it causes the basement magnetic lock and breaker to fail—turning the "safe room" into a trap. You *must* go upstairs.
2. **Tool 1 — Hand-Crank Dynamo Flashlight (`[F]` toggle / `[R]` crank):** Illuminates the corridor with a tight volumetric cone, revealing trip hazards, door latches, and clues. **Cost:** Cranking emits a loud mechanical whirr (18m sound radius) that pulls the Stalker's Micro AI; running it bright makes you visible in its sight cone.
3. **Tool 2 — Directional Parabolic Acoustic Scope (`[RMB]` hold):** Switches to a diegetic green-phosphor waveform HUD that lets you *hear and see* sound vectors through drywall (detecting the Stalker's breathing or footsteps in the next room). **Cost:** Holding it extinguishes your flashlight and slows movement to a crawl—forcing blind vulnerability while gathering intel.
4. **Tool 3 — Breath-Hold & Acoustic Decoys (`[Space]` hold breath / `[Q]` toss relay chime):** Holding breath silences player breathing inside lockers/alcoves for up to 7 seconds before an audible gasp. Tossing a magnetic chime pulls the Stalker to another doorway, but you only carry 3 per shift.
5. **Escalating Stakes (5 Hourly Cycles, 00:00 → 05:00):** Each hour unlocks deeper apartments (4A → 4B → 4C → 4D → Roof/Stairwell), tightens breaker timers, introduces **false-echo mimics** (distinguishable only by a subtle 60 Hz tape-hiss artifact on the parabolic scope—rewarding attentive players), and finally violates the basement booth itself at 04:00.

---

## 5. Dread Curve, Scare Budget & AI Director Rules

- **Tension–Release Curve:** Managed by the **Macro AI Director** via a normalized `menace` scalar (`0.0` to `1.0`).
  - `0.00–0.35 (Dread / Exploration)`: Ambient floor active, distant structural groans, environmental storytelling, Stalker patrols off-sector.
  - `0.35–0.70 (Terror / Stalking)`: Director nudges Stalker to adjacent rooms; player hears occluded footsteps, mimics, and occasional wrong silence.
  - `0.70–0.90 (Peak Chase / Hiding)`: Active sight or loud sound triggers Stalker investigation/pursuit; dynamic low-end percussion & heartbeat layer fade in.
  - `0.90–1.00 (Forced Bleed-Down)`: Once menace saturates for >18s or player escapes a close call, Director pulls Stalker into the maintenance shaft for 30–45s of false relief so the nervous system resets.
- **Scare Budget (Hard Cap):** Maximum **2 high-intensity audiovisual stingers** in the entire 30-minute game (0 in the first 5 minutes). 90% of scares come from *anticipation, implication, peripheral geometry shifts, and spatial audio*.
- **Checkpoint Scarcity & Ironman Mode:** Standard mode auto-saves at the start of each Hour (01:00, 02:00, 03:00, 04:00) in IndexedDB. **Night Shift (Ironman)** unlocks after first attempt: zero checkpoints, permadeath resets to 23:45 while preserving meta-logs.

---

## 6. Story Outline & Bleak Non-Redemptive Ending

- **Act I (23:45–01:30 — Routine Fracture):** Resetting Relays 4A and 4C reveals torn eviction notices, a locked child's bedroom painted over in municipal grey, and audio logs from a prior night dispatcher who "stopped answering buzzer 4B."
- **Act II (01:30–03:30 — Complicity Hints):** Inside 4D, you find a municipal compliance binder. The acoustic relays are not structural sensors—they are **phase-canceling white-noise emitters** installed to mask sound coming *out* of Unit 4B. The Stalker begins mimicking fragments of a frantic 911 call instead of your check-in phrase.
- **Act III (03:30–05:00 — Safe-Room Betrayal & Unit 4B):** At 04:00, the basement booth's "safe" door is already ajar when you return, and the tape deck is playing a recording of *you* six months ago clicking "Mute Intercom — False Alarm" on Unit 4B while someone pounded on the stairwell fire door.
- **The Ending (05:00 — Catharsis Denial & Retroactive Reframing):**
  - You reset the final relay inside Unit 4B. The entity does not lunge; it sits motionless behind the jammed interior fire door, tapping a slow, weak rhythm that matches the 6-month-old incident report.
  - The 05:00 dawn lock clicks open. You walk out into the pale, empty lobby. There is no monster corpse, no police rescue, no absolution.
  - On the lobby clipboard, the demolition clearance form auto-stamps: **`ACOUSTIC ANOMALY SUPPRESSED — RECORDING OVERWRITTEN — OPERATOR 04 CLEARED`**.
  - Retroactive reframing: Every relay you fought so hard to calibrate *was* the cover-up. You did not survive a haunting; you finished erasing the only evidence of the person you let die in 4B six months ago.
  - **Non-Destructive Meta Persistence:** IndexedDB saves `ending_witnessed: true`. On any subsequent browser visit, the page `<title>` quietly reads `UNIT 4B — STILL RECORDING`, the favicon shifts to a faint red REC dot, and the lobby clipboard already has your local browser timestamp logged from your prior shift. (Strictly in-app; zero access to real files/camera/mic; disclosed on the credits/safety screen.)

---

## 7. Player-Safety Layer (Non-Diluting)
- **Content-Warning Splash:** Explicit adult psychological horror warning (claustrophobia, implied death/neglect, intense audio tension).
- **Photosensitivity (WCAG 2.3.1):** Hard-capped strobe/flicker rate at **<= 3 flashes/sec**; fluorescent flicker uses smooth low-frequency sinusoidal dimming, never full-screen white strobes.
- **Audio Safety:** Master volume + separate Ambience/SFX/Voice sliders + mandatory **-1 dBFS brickwall limiter** on the Web Audio master bus so no stinger ever causes ear pain.
- **Comfort & Accessibility:** Adjustable FOV (65°–95°), Head-Bob toggle (0%–100%), Motion Vignette toggle, full key/gamepad remapping, and **Directional Closed Captions** (e.g., `[RIGHT — WET BREATHING]`, `[BEHIND — DOORKNOB TURNING]`) that preserve spatial horror for deaf/hard-of-hearing or speaker-only players.
