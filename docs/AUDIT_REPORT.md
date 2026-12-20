QUIET HOURS — End-to-End Audit Report (v1.0.1 / Commit 32cdd4c)
Date: 2026-12-19 | Repo: ItsRudraksh/quiet-hours | Live URL: itsrudraksh.github.io/quiet-hours | HEAD Audited: 32cdd4cdd692f5dbf7d32a77466d8a11ad90dd3f (feat(audio): add CC0 BigSoundBank foley & ambience pipeline (v1.0.1))
|---|---|
1. Executive Verdict
CONDITIONAL SHIP — Playable Showcase Ready, Not Yet Commercial / Full-Distribution Ready.


The core technical spine of QUIET HOURS v1.0.1 is genuinely solid: TypeScript compiles with 0 errors, Vite 8.4.4 builds cleanly in 805ms, live GitHub Pages matches main (assets/index-CyU4OEkK.js) byte-for-byte, all 20 runtime assets (9 Poly Haven CC0 WebP textures, 3 Blender 5.1.1 meshopt GLBs, and 8 BigSoundBank CC0 Opus .ogg audio files totaling 367.3 KB) return HTTP 200 with 20/20 verified SHA256 hashes, AudioContext unlocks cleanly on user gesture, WebGPU falls back cleanly to WebGL2, and sw.js (quiet-hours-v5) activates with network-first HTML caching.


However, it is not ready for wide release without fixing 6 P1 blockers:


1. Zero recorded/synthesized voice-over for tape logs and the climactic 911 plea (text captions only, undercutting the core acoustic-horror hook).
2. Primitive geometric Stalker visual instead of a rigged horror silhouette.
3. Missing Gamepad Hold-Breath and Touch Decoy/Hold-Breath controls.
4. playwright.config.ts hardcoded to Windows (msedge + npm.cmd) with no CI E2E job and no audio asset assertions in alpha-shift.spec.ts.
5. README.md line 52 omitting BigSoundBank CC0 1.0 audio credits.
6. Missing loading progress / WebGL2 fatal-error fallback UI.
2. Rehydration & Sync Summary
* PDF Read: All 47 pages of Gemini_Horror-Game-Pre-Production-Launch_20261220-0046.pdf (24 messages: 12 user prompts, 12 assistant replies, exported 2026-12-20 00:46).
* Repo Diff (e3d57fd -> 32cdd4c): 51 files changed (+1,618 / -110). Added README.md, LICENSE, src/audio/SampleBank.ts, 8 BigSoundBank .ogg files in public/assets/audio/, checkpoint resume (#qh-resume-checkpoint-btn), 4 bus volume sliders, Motion Vignette toggle, Gamepad/touch/keybind remapping, and removed tools/raw_assets/ (12 files) and evidence/screenshots/ (14 PNGs) from git tracking.
* BigSoundBank Integration Verification: COMPLETE in repo (scripts/fetch-assets.ps1 lines 120–166, 8 .ogg files = 376,092 B = 0.359 MB <= 1.5 MB cap, 20/20 SHA256 match ASSETS.md, loaded via SampleBank.ts, wired into AudioEngine.ts ensureRainLoop() on ambienceBus + ProceduralFoley.ts playSampleSlice(), precached in public/sw.js quiet-hours-v5). Note: rain_concrete.ogg is 2-ch stereo (appropriate for non-spatial ambience bed) while the other 7 spatialized samples are 1-ch mono (48 kHz Opus).
* Build & Smoke Test Evidence:
   * npm ci (Node v22.14.0): 30 packages, 0 vulnerabilities.
   * npm run typecheck: PASS (0 errors).
   * npm run build: PASS in 805ms (dist/assets/index-CyU4OEkK.js 1,088.45 kB / 298.33 kB gzip + 6.19 MB .map).
   * Local Preview Smoke Test (http://localhost:4173/): PASS — 0 console/page/network errors, 20/20 assets HTTP 200 (8/8 .ogg, 9/9 .webp, 3/3 .glb), AudioContext state running (44100 Hz), WebGL2 fallback active (32 draw calls, 2,817 tris), SW activated.
   * Live Pages Smoke Test (https://itsrudraksh.github.io/quiet-hours/): PASS — exact bundle match (assets/index-CyU4OEkK.js), 20/20 assets HTTP 200, 0 page errors, AudioContext running, WebGL2 fallback active. (SW registration skipped in VM headless test solely due to VM outbound TLS proxy cert.)
   * Playwright E2E on VM CPU SwiftShader: 3/3 timed out on real-time holds (3.5s calibration / 28s ColdOpen) because SwiftShader runs at ~1.5 FPS (670.7 ms/frame) while Loop.ts clamps dt, preventing game-time from advancing within 10s/45s wall-clock timeouts. Hardware GPU run required on local RTX 3050.
3. Subsystem Audit Findings (P0–P3)
ID
	Severity
	Area
	Evidence
	Impact
	Recommended Fix
	AUD-01
	P1
	Narrative / Audio
	src/narrative/ColdOpen.ts:103, src/main.ts:596-604, src/narrative/EndingSequence.ts:116 — Tape Logs #1–#3, check-in, and 05:00 911 plea play only tape_deck_play/tape_rewind_voice + text captions; zero VO files exist in public/assets/audio/.
	Core acoustic-horror premise ("4-second voice-mimicry & retroactive complicity 911 plea") loses visceral dread without audible human voices.
	Generate/record 5 short bandpass-filtered VO clips (<=300 KB Opus total), route to voiceBus with ambience ducking.
	AUD-02
	P1
	Visuals / AI
	src/ai/StalkerVisual.ts (135 lines) renders primitive Three.js shapes rather than a rigged horror silhouette GLB.
	Breaks immersion when player spots the Stalker in flashlight cone during 01:00–04:30 encounters.
	Author low-poly rigged silhouette GLB in Blender 5.1.1 with procedural head-tilt/breathing and gltf-transform meshopt.
	AUD-03
	P1
	Input Parity
	README.md:15,19 & src/main.ts:705-835,884-945 — Gamepad lacks Hold-Breath binding; Touch lacks Decoy Chime and Hold-Breath buttons.
	Gamepad and mobile/tablet players cannot use core stealth survival tools.
	Bind Gamepad L3/Y to Hold Breath; add Touch DECOY and BREATH buttons in index.html and src/main.ts.
	AUD-04
	P1
	CI & E2E Tests
	playwright.config.ts:14,20 hardcodes channel: "msedge" and command: "npm.cmd run preview"; .github/workflows/deploy-pages.yml omits Playwright; tests/e2e/alpha-shift.spec.ts:42,84-99 omits /assets/audio/*.ogg HTTP 200 & SHA256 checks.
	E2E suite fails out-of-the-box on Linux/macOS/CI; broken audio assets could deploy undetected.
	Make playwright.config.ts OS-aware, add audio .ogg assertions + catch/Ironman test to alpha-shift.spec.ts, and add headless smoke job in deploy-pages.yml.
	AUD-05
	P1
	Documentation / Licensing
	README.md:52 states Audio is procedural-only Web Audio and omits BigSoundBank CC0 1.0 credits. Drive ASSETS.md lacked the 8 BigSoundBank hashes (fixed in this audit).
	Public repo credit ledger conflicts with shipped public/assets/audio/*.ogg files.
	Update README.md Asset Credits to list BigSoundBank CC0 1.0 (8 recordings, IDs s0095–s2195).
	AUD-06
	P1
	UX / Resilience
	index.html & src/main.ts:1261 log bootstrap errors only to console.error with no visible loading bar or WebGL2/WebGPU fallback error UI.
	Players on unsupported GPUs or slow connections see a blank dark screen with no feedback.
	Add preloader progress bar and visible fatal-error card in index.html / src/main.ts.
	AUD-07
	P2
	Build & Payload
	vite.config.ts:19 sets sourcemap: true (deploying 6.19 MB index-CyU4OEkK.js.map); single JS chunk is 1,088.45 kB (298.33 kB gzip), triggering Vite's 500 kB warning.
	Unnecessary GitHub Pages artifact bloat and slower initial parse on low-end devices.
	Set sourcemap: 'hidden' (or false in prod) and split three into a dedicated vendor chunk.
	AUD-08
	P2
	Visuals / Post-FX
	src/main.ts:421 implements CSS Motion Vignette only; no Three.js TSL PostProcessing pass (film grain, subtle bloom on amber CRT/LEDs, chromatic aberration).
	Visual atmosphere remains slightly clinical compared to TDD post-FX spec.
	Add Quality-Tier-gated TSL PostProcessing pass in Renderer.ts (disabled on LOW tier).
	AUD-09
	P2
	Audio Depth
	src/audio/AudioEngine.ts:100 uses a single concrete ConvolverNode IR and single rain_concrete bed across all 3 zones; ProceduralFoley.ts still synthesizes crank, scope hum, chime, and hold-breath.
	Booth, Corridor, and Dawn Lobby sound acoustically identical; mechanical tools sound synthetic next to real BigSoundBank footsteps/doors.
	Add 3 zone-specific IRs + distinct fluorescent/dawn-street beds + CC0 tool/surface foley samples.
	AUD-10
	P3
	Localization & UI Audio
	All UI/caption/document strings are hardcoded English; UI menus have no hover/click/page-turn SFX.
	Limits non-English release and makes document/pause menus feel quiet/flat.
	Extract strings to src/i18n/en.json and add subtle UI click/paper SFX on sfxBus.
	4. Director Critique (Player Perspective)
* First-30-Seconds Dread (Strong — 8/10): The Safety Splash -> dark concrete booth -> CRT amber glow -> tape check-in -> sudden wrong_silence cut of rain_concrete -> frosted-glass doorknob depression is genuinely effective and establishes atmosphere immediately. Weakness: without an actual human voice on the check-in tape, the player is reading captions instead of listening to their own voice get echoed.
* Dread Curve & Scare Budget (Good — 7.5/10): The 5-hour progression (23:45 -> 05:00), 90-second breaker countdown, MacroDirector menace pacing, and 04:00 Safe-Room Betrayal (returning to find the booth door ajar) hit the Game Bible structure cleanly. Weakness: all four corridor hours (00:00–03:00) share the exact same 3.5-second hold-[E] relay calibration mechanic, which becomes mechanically repetitive by Hour 03:00.
* Retention Paradox (Fair — 6.5/10): Telemetry hooks (first_quit_sec, deaths, relays_calibrated, JSON export) are implemented, and the 1-hour checkpoint resume fixes the biggest frustration bug from v1.0.0. However, first-time players get minimal onboarding for the Parabolic Scope (RMB), Hold Breath (Space), and Decoy Chime (Q) before the Stalker begins hunting.
* Does the Ending Land? (Mixed — 7/10): Architecturally and thematically, stepping out of the dark claustrophobic corridor into the grey 05:00 Dawn Lobby and stamping the Demolition Clearance clipboard is a sharp, bleak Game Bible payoff, and the post-reload tab title (UNIT 4B — STILL RECORDING) + Ironman unlock is a great non-destructive meta touch. Plainly weak point: the 911 plea reveal at stamp time is text-only captions over tape noise — adding a real muffled 6-second voice clip would double the emotional punch.
5. Missing-Content Coverage Matrix (Present / Placeholder / Missing)
Channel / Domain
	Sub-Item
	Status
	Notes
	Audio
	Footsteps (concrete)
	Present
	footsteps_concrete.ogg (CC0)
	Audio
	Footsteps (linoleum / lobby tile)
	Missing
	Reuses concrete sample
	Audio
	Doors (creak, glass knock, metal knock)
	Present
	door_creak_handle, door_knock_glass, door_knock_metal
	Audio
	Tools (dynamo crank, scope hum, decoy chime)
	Placeholder
	Procedural Web Audio synth only
	Audio
	Stalker cues (breathing, footsteps, mimicry echo)
	Present
	stalker_breathing.ogg, footsteps_concrete.ogg, tape_rewind_voice.ogg
	Audio
	UI sounds (clicks, hover, binder page turn)
	Missing
	Silent UI interactions
	Audio
	Hold-breath / catch / death cues
	Placeholder
	Procedural synth only
	Audio
	Ambience beds per zone
	Placeholder
	Single rain_concrete.ogg + dread-worklet across all zones
	Audio
	Reverb / occlusion zones
	Placeholder
	Single concrete ConvolverNode IR + per-source lowpass occlusion
	Audio
	Adaptive music / stingers / silence design
	Placeholder
	dread-worklet + heartbeat pulse + wrong-silence cut; no stems/stingers
	Audio
	Mix buses, limiter, LUFS & ducking
	Placeholder
	4 buses + -1 dBFS limiter present; no sidechain ducking
	Dialogue & Narrative
	Voice-over (check-in, Tape Logs #1–#3, 911 plea)
	Missing
	Text captions only
	Dialogue & Narrative
	Radio chatter
	Missing
	None
	Dialogue & Narrative
	Diegetic documents & closed captions
	Present
	Eviction notice, Compliance Binder, directional captions
	Dialogue & Narrative
	Localization / i18n hooks
	Missing
	Hardcoded English
	Visuals & Video
	Hero 3D models & PBR textures
	Present
	3 Blender GLBs + 9 Poly Haven WebP maps
	Visuals & Video
	Secondary environment props & Stalker model
	Placeholder
	BoxGeometry props & primitive StalkerVisual
	Visuals & Video
	Lighting, shadows & Quality Tiers/DRS
	Present
	3 tiers + dynamic resolution scaling
	Visuals & Video
	VFX & particles (dust, rain streaks, sparks)
	Missing
	None
	Visuals & Video
	Post-processing (grain, bloom, CA)
	Placeholder
	CSS Motion Vignette only
	Visuals & Video
	UI/HUD, diegetic CRT & clipboard
	Present
	Safety splash, Pause, F3 HUD, Parabolic HUD, CRT, Clipboard
	Visuals & Video
	Key art, OG card, loading & fatal-error screen
	Missing
	Inline SVG icon only; no preloader or fatal-error UI
	Gameplay
	Core loop, Stalker AI, checkpoints & ending
	Present
	Full 23:45–05:00 shift, 2-layer AI, IndexedDB checkpoints & meta
	Gameplay
	Onboarding / tutorialization & input parity
	Placeholder
	Minimal 1-line hints; missing Gamepad Hold-Breath & Touch Decoy/Breath
	Gameplay
	Telemetry & playtest bots
	Placeholder
	TelemetryStore + 2 Playwright specs; missing audio/catch/Ironman E2E
	Production
	README, CI, PWA & License Ledger
	Placeholder
	PWA & ASSETS.md strong; README misses BigSoundBank; CI lacks Playwright