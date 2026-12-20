FIX_PLAN.md — Prioritized Remediation Plan & Executor Briefs (v1.0.2)
Baseline Commit: 32cdd4c (v1.0.1) | Policy: Report-first; all repo code/doc/CI changes are scoped into self-contained executor briefs below.
Executive Summary & Dependency Order
The remediation sequence is strictly arranged in operational order to ensure complete CI coverage, asset verification, and build infrastructure stability prior to downstream multimedia and rendering integration.


Priority
	Brief Identifier
	Target Execution Model
	Primary Scope & Pre-conditions
	P1
	Brief #8A
	gemini-helium-medium
	Hygiene, Input Parity, Resilient Loader & CI/E2E Guardrails. Zero external dependencies; unblocks verification pipeline.
	P1
	Brief #8B
	gemini-4-hydrogen-medium
	Narrative Voice-Over (5 clips) & Bus Ducking Pass. Dependent on Brief #8A audio guard and external VO ingestion.
	P1/P2
	Brief #8C
	gemini-4-hydrogen-medium
	Rigged Stalker Silhouette GLB, Zone Reverb IRs & Quality-Gated TSL Post-FX. Dependent on Brief #8A CI baseline.
	Brief #8A — v1.0.2 CI/E2E Guardrails, README Credits, Input Parity & Loader UX
# EXECUTOR BRIEF #8A — CI/E2E Guardrails, README Credits, Input Parity & Resilient Loader
**Recommended Model:** `gemini-helium-medium`


## Scoped Objective
Close P1 production, input-parity, UX resilience, and test-coverage gaps identified in `AUDIT_REPORT.md` (AUD-03, AUD-04, AUD-05, AUD-06, AUD-07):
1. Update `README.md` Asset Credits (line 52) to credit BigSoundBank CC0 1.0 for the 8 shipped `.ogg` audio files (`s1019`, `s1318`, `s1159`, `s0320`, `s0095`, `s0570`, `s2157`, `s2195`).
2. Add Gamepad Hold-Breath binding (`L3` / button 10 or `Y` / button 3) and Touch `DECOY` + `BREATH` buttons to `index.html` and `src/main.ts`, updating the `README.md` Controls table.
3. Add a clean preloader progress bar and fatal WebGL2/WebGPU/bootstrap error fallback card in `index.html` and `src/main.ts` (replacing silent `console.error`-only failure).
4. Make `playwright.config.ts` cross-platform (`process.platform === 'win32' ? 'npm.cmd run preview' : 'npm run preview'`; default Chromium when not Windows or when `CI=true`) and extend `tests/e2e/alpha-shift.spec.ts` to assert HTTP 200 + 64-char `ASSETS.md` SHA256 for all 8 `/assets/audio/*.ogg` files.
5. Add a headless Playwright smoke-test job to `.github/workflows/deploy-pages.yml` (verifying 0 console/page errors, 20/20 assets HTTP 200, AudioContext running, and playable loop).
6. In `vite.config.ts`, set `build.sourcemap = 'hidden'` and split `three` into a `three-vendor` manual chunk to eliminate the 6.19 MB deployed map and 500 kB chunk warning.


## Files In Scope
- `README.md`
- `index.html`
- `src/main.ts`
- `playwright.config.ts`
- `tests/e2e/alpha-shift.spec.ts`
- `.github/workflows/deploy-pages.yml`
- `vite.config.ts`


## Files Out of Scope
- `src/ai/*`, `src/audio/*`, `src/level/*`, `public/assets/*`, `ASSETS.md`, `scripts/fetch-assets.ps1`


## Acceptance Tests
- `npm run typecheck` exits 0.
- `npm run build` exits 0 with no >500 kB main chunk warning and no `.js.map` exposed in `dist/` (or hidden).
- `npx playwright test` passes 3/3 tests on RTX 3050 Edge AND verifies all 20 assets (9 `.webp`, 3 `.glb`, 8 `.ogg`) return HTTP 200 with matching SHA256 in `ASSETS.md`.
- Gamepad Hold-Breath and Touch `DECOY`/`BREATH` buttons trigger their respective gameplay actions without console errors.
- Simulating a renderer init error displays the visible fallback error card instead of a blank screen.


## Verification Command
```powershell
npm run typecheck; npm run build; npx playwright test
Stop Conditions
* Stop immediately if any existing test regresses, if WebGPU/WebGL2 initialization breaks, or if dist/ payload increases. Do NOT git push; report exact diffs and test output for Director sign-off.



## Brief #8B — Narrative Voice-Over Integration & Ambience Bus Ducking


```markdown
# EXECUTOR BRIEF #8B — Narrative Voice-Over (5 Clips) & Bus Sidechain Ducking
**Recommended Model:** `gemini-4-hydrogen-medium`
**Prerequisite:** 5 CC0 / original voice-over `.ogg` clips placed in `public/assets/audio/` (`vo_checkin.ogg`, `vo_tape1.ogg`, `vo_tape2.ogg`, `vo_tape3_betrayal.ogg`, `vo_911_plea.ogg`) totaling <= 350 KB Opus mono (-16 LUFS, telephone/tape bandpass 300–3400 Hz).


## Scoped Objective
Close AUD-01 and GAP-07 by wiring audible voice-over playback into the Cold Open, Tape Logs #1–#3, and the 05:00 Dawn Lobby 911 plea, routed through `voiceBus` with smooth `ambienceBus` ducking (-6 dB while VO plays, 0.35s release).


## Files In Scope
- `src/audio/SampleBank.ts`
- `src/audio/AudioEngine.ts`
- `src/audio/ProceduralFoley.ts`
- `src/narrative/ColdOpen.ts`
- `src/narrative/EndingSequence.ts`
- `src/main.ts`
- `public/sw.js` (bump `CACHE_NAME` to `quiet-hours-v6` and precache the 5 VO `.ogg` files)
- `ASSETS.md` (append SHA256 hashes for the 5 VO files)


## Files Out of Scope
- `src/ai/*`, `src/level/*`, `src/render/*`, `vite.config.ts`


## Acceptance Tests
- Total `public/assets/audio/*.ogg` remains <= 1.5 MB.
- `AudioEngine.duckAmbienceForVoice(durationSec)` smoothly ducks `ambienceBus` without clipping or clicks, still respecting the `-1 dBFS` brickwall limiter.
- Cold Open check-in, Tape Logs #1–#3, and 05:00 clipboard stamp each play their matching VO clip on `voiceBus` with synchronized closed captions and graceful fallback if offline.
- `npm run typecheck`, `npm run build`, and `npx playwright test` pass with 0 errors and 25/25 assets HTTP 200.


## Verification Command
```powershell
npm run typecheck; npm run build; npx playwright test
Stop Conditions
* Stop if the 5 VO .ogg files are not yet present in public/assets/audio/ (do NOT fabricate or download unlicensed VO). Do NOT git push.



## Brief #8C — Rigged Stalker Silhouette GLB, Zone Reverb IRs & Quality-Gated TSL Post-FX


```markdown
# EXECUTOR BRIEF #8C — Stalker Silhouette GLB, Per-Zone Reverb IRs & TSL Post-FX
**Recommended Model:** `gemini-4-hydrogen-medium`


## Scoped Objective
Close AUD-02, AUD-08, and AUD-09 while maintaining the RTX 3050 >= 60 FPS (target 120 FPS) budget:
1. Extend `tools/blender/generate_hero_props.py` to generate an eerie low-poly Stalker silhouette GLB (`public/assets/models/stalker_silhouette.glb`, <= 2,500 tris, meshopt compressed <= 40 KB) and load it in `src/ai/StalkerVisual.ts` with procedural breathing/head-tilt and graceful fallback.
2. Add 3 zone-specific procedural impulse responses in `src/audio/AudioEngine.ts` (cramped Booth, reflective Floor 4 Corridor, airy Dawn Lobby) switched automatically on zone transition.
3. Add a Quality-Tier-gated post-processing pass (subtle film grain + amber CRT/LED bloom on `HIGH`, disabled on `LOW`) strictly respecting WCAG 2.3.1 (<= 3 flashes/sec).


## Files In Scope
- `tools/blender/generate_hero_props.py`
- `scripts/fetch-assets.ps1`
- `src/render/AssetLoader.ts`
- `src/render/Renderer.ts`
- `src/render/QualityManager.ts`
- `src/ai/StalkerVisual.ts`
- `src/audio/AudioEngine.ts`
- `src/main.ts`
- `public/sw.js` (precache `stalker_silhouette.glb`, bump cache version)
- `ASSETS.md`


## Files Out of Scope
- `src/narrative/*`, `src/persistence/*`, `README.md`


## Acceptance Tests
- `scripts/fetch-assets.ps1` runs idempotently and logs `stalker_silhouette.glb` SHA256 into `ASSETS.md`.
- Hardware WebGPU frame time remains <= 16.7 ms (>= 60 FPS) on RTX 3050 `HIGH` tier with <= 60 draw calls and 0 console/page errors.
- `npm run typecheck`, `npm run build`, and `npx playwright test` pass 100%.


## Verification Command
```powershell
pwsh -File scripts/fetch-assets.ps1; npm run typecheck; npm run build; npx playwright test
Stop Conditions
* Stop if WebGL2 fallback breaks under TSL post-FX or if RTX 3050 FPS drops below 60 FPS on HIGH tier. Do NOT git push.