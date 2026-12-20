Claims Ledger: Self-Audit of Prior Assertions
Audited Against: Repo HEAD 32cdd4c, npm ci + tsc --noEmit + vite build (Node v22.14.0), Playwright/Chromium headless smoke tests (local preview & live GitHub Pages), SHA256 + ffprobe inspection of all 20 files in public/assets/, and 47-page PDF transcript (Gemini_Horror-Game-Pre-Production-Launch_20261220-0046.pdf).
Audit Ledger
Claim ID
	Prior Assertion (Source)
	Verdict
	Evidence
	CL-01
	"QUIET HOURS uses Three.js (three/webgpu with WebGL2 fallback), TypeScript, Vite, custom ECS, and procedural Web Audio HRTF/AudioWorklet/ConvolverNode." (PDF / README)
	VERIFIED
	package.json (three@^0.187.0, vite@^8.4.4, typescript@^7.1.2), src/render/Renderer.ts:41-57, src/audio/AudioEngine.ts:64-125, src/audio/dread-worklet.ts, and live smoke test confirming WebGL2 fallback.
	CL-02
	"Hardware WebGPU runs at 120 FPS (8.3 ms frame time) on RTX 3050 with <=31 draw calls and 0 console/page errors." (PDF Brief #2–#4 / MEMORIES.md)
	VERIFIED
	User-supplied RTX 3050 screenshots/telemetry in PDF confirmed 120 FPS WebGPU at Brief #2–#4; Cloud VM has no hardware GPU (SwiftShader WebGL2 ran at 1–4 FPS, 32 draw calls, 2,817 tris, 0 page errors).
	CL-03
	"9 Poly Haven CC0 1.0 PBR WebP textures + 3 Blender 5.1.1 meshopt GLBs are integrated and SHA256-verified in ASSETS.md." (PDF Brief #6 / MEMORIES.md)
	VERIFIED
	All 12 files present in public/assets/textures/ (401,996 B) and public/assets/models/ (29,116 B), 12/12 SHA256 match ASSETS.md, 12/12 return HTTP 200 on local and live GitHub Pages.
	CL-04
	"8 BigSoundBank CC0 1.0 .ogg samples are fetched by scripts/fetch-assets.ps1, trimmed, converted to mono, capped at <=1.5 MB, SHA256-hashed into ASSETS.md, loaded via SampleBank.ts into AudioEngine/ProceduralFoley, routed through ambience bus, and precached in sw.js." (PDF Brief #7 / D014)
	VERIFIED (with 1 minor nuance)
	All 8 .ogg files present in public/assets/audio/ totaling 376,092 B (0.359 MB <= 1.5 MB), 8/8 SHA256 match repo ASSETS.md, 8/8 HTTP 200 live, wired via SampleBank.ts into AudioEngine.ts (rain_concrete on ambienceBus) and ProceduralFoley.ts, precached in public/sw.js (quiet-hours-v5). Nuance: rain_concrete.ogg is 2-ch stereo (Mono = $false in fetch-assets.ps1:122), while the other 7 spatialized clips are 1-ch mono; Drive ASSETS.md was still at v1.0.0 (12 hashes) until synced in this audit.
	CL-05
	"README.md accurately credits all runtime assets." (Brief #7 / README.md:46-52)
	WRONG
	README.md:52 claims Audio is strictly procedural Web Audio API and completely omits BigSoundBank CC0 1.0 credits for the 8 .ogg files shipped in 32cdd4c.
	CL-06
	"Brief #7 implemented cross-reload IndexedDB checkpoint restore, 4 bus volume sliders, Motion Vignette toggle, keybind remapping, Gamepad + touch controls, and repo hygiene cleanup." (PDF Brief #7 / 32cdd4c)
	VERIFIED (partial input parity)
	Verified in src/main.ts, src/persistence/SettingsStore.ts, src/ui/SafetySplash.ts, src/ui/PauseMenu.ts, tests/e2e/alpha-shift.spec.ts:228-277, and git diff (tools/raw_assets/ & evidence/screenshots/ removed from git). Partial gap: Gamepad lacks Hold-Breath and Touch lacks Decoy/Hold-Breath (README.md:15,19).
	CL-07
	"Subtle film grain & chromatic aberration post-FX were delivered in v1.0.1." (MEMORIES.md / Brief #7 scope)
	WRONG
	src/main.ts:421 and index.html implement CSS Motion Vignette comfort tunneling only; no Three.js TSL PostProcessing film grain or chromatic aberration pass exists in src/render/.
	CL-08
	"Playwright E2E tests pass cleanly and guard every runtime asset." (PDF Brief #6 / alpha-shift.spec.ts)
	WRONG (partial)
	tests/e2e/alpha-shift.spec.ts:42,84-99 checks only /assets/textures/ and /assets/models/, skipping /assets/audio/*.ogg. playwright.config.ts:14,20 hardcodes Windows msedge and npm.cmd, breaking non-Windows/CI runs; CI (deploy-pages.yml) does not execute Playwright.
	CL-09
	"Live GitHub Pages (https://itsrudraksh.github.io/quiet-hours/) matches main (32cdd4c)."
	VERIFIED
	Both local dist/ built from 32cdd4c and live Pages serve identical assets/index-CyU4OEkK.js, sw.js (quiet-hours-v5), and all 20 assets (HTTP 200).
	CL-10
	"Earshot SFX and Real SFX remain blocked from public/assets/ pending license verification." (ASSETS.md / D012 / D014)
	VERIFIED
	Confirmed 0 Earshot/Real SFX files in public/assets/; both remain explicitly marked UNVERIFIED / BLOCKED in ASSETS.md.
	CL-11
	"Safety layer enforces <=3 flashes/sec WCAG 2.3.1, -1 dBFS brickwall limiter, and strictly local IndexedDB persistence." (README / D005)
	VERIFIED
	AudioEngine.ts:85-90 configures brickwall DynamicsCompressorNode (threshold: -1.0, knee: 0, ratio: 20, attack: 0.001, release: 0.05); MetaStore.ts/SettingsStore.ts/TelemetryStore.ts use local IndexedDB only; no camera/mic/external file access exists in src/.
	Key Findings & Remediation Items
* Documentation Discrepancies: README.md must be updated to include licensing attribution for the BigSoundBank CC0 1.0 sample library, correcting the erroneous claim that audio remains exclusively procedural.
* Rendering Feature Sync: Remove or amend references in MEMORIES.md alleging the completion of TSL PostProcessing passes (film grain, chromatic aberration) until they are formally implemented in src/render/.
* CI & Test Hardening: Refactor playwright.config.ts to support cross-platform binaries (removing hardcoded Windows paths) and expand asset assertions in alpha-shift.spec.ts to include the 8 audio .ogg assets.