DECISIONS.md — Append-Only Decision Log

Date
Decision
Alternatives Considered
Rationale
Status
2026-12-19
D001 — Concept: QUIET HOURS (Acoustic-mimicry survival horror in condemned Block 14 with retroactive complicity ending)
DEAD RECKONING (deep-sea sonar), SHIFT 09: COLD STORAGE (morgue)
Delivers strongest 30-second spatial-audio cold open, tight risk/reward mastery loop, dense indie scope, and earned catharsis-denial ending.
Active
2026-12-19
D002 — Tech Stack: Three.js (three/webgpu + WebGL2 fallback) + TS + Vite + Custom ECS + Web Audio HRTF/Worklet
Babylon.js, PlayCanvas, Godot 4.7 Web, Unity WebGL, UE5 Native, Custom C++
Zero-install web launch (<15 MB VS), cross-browser 2026 WebGPU + WebGL2 fallback, native HRTF/AudioWorklet, avoids Godot's 39.5 MB WASM & COOP/COEP friction.
Active
2026-12-19
D003 — Execution Path: Hybrid (Local agy primary + Cloud Director/Judge)
Pure Cloud (Path A), Pure Local without Cloud QA
Local laptop has RTX 3050 + Node v24.12 + Blender 5.1.1 + FFmpeg; Cloud VM lacks GPU/Blender/Playwright. Hybrid maximizes visual/audio fidelity and speed.
Active
2026-12-19
D004 — Active Skill Cap: 8 Curated Skills in .agents/skills/
Installing all 120+ game/3D skills
Prevents agy context bloat and cross-engine hallucination; covers Three.js core/lighting/post-FX/perf/pipeline, Stalker AI, Audio, and Blender glTF export.
Active
2026-12-19
D005 — Non-Destructive Meta & WCAG 2.3.1 Safety Floor
Uncapped strobe scares; aggressive fake-OS popups
Hard cap <=3 flashes/sec, -1 dBFS brickwall audio limiter, directional captions, and strictly in-app IndexedDB/title/favicon meta preserve adult dread without harming players.
Active
2026-12-19
D006 — Executor Model Routing: gemini-helium-medium (standard coding), gemini-helium-low (mechanical edits), gemini-4-hydrogen-medium (complex AI/WebGPU/AudioWorklet)
Using Hydrogen XHigh for everything; using Helium Low for all tasks
Verified via agy models that both Helium and Hydrogen tiers are directly selectable. Routing balances fast iteration velocity on scoped briefs with deep reasoning on complex systems.
Active
2026-12-19
D007 — Brief #1 Conditional Pass; fold canon/visual/perf polish into Brief #2 (assigned to gemini-4-hydrogen-medium)
Issuing a separate micro-fix brief before Brief #2
Brief #1 build is clean (0 TS errors, 227.51 kB gzip, 24 draw calls, 1,507 tris) and Safety Splash/CRT framing are strong. Folding the 3 targeted fixes (canon header, procedural booth grime/frosted glass + reel deck prop, 1 FPS audit) into Brief #2 saves a round-trip while shipping the 30s HRTF/AudioWorklet Cold Open.
Active
2026-12-19
D008 — Brief #2 PASS (120 FPS WebGPU); dispatch Brief #3 (4th-Floor Corridor, Hand-Crank Flashlight, Parabolic Scope, Relays & Noise EventBus) to gemini-helium-medium
Building Stalker AI before corridor/tools are playable
Brief #2 hit native 120 FPS (8.3 ms) on hardware WebGPU with 31 draw calls, 0 errors, clean AudioWorklet bundling, and strong frosted-glass/CRT/caption atmosphere. Building the 4th-floor corridor, AABB collision, and flashlight/parabolic risk-reward tools next establishes the physical level and NoiseEvent bus that Brief #4's Macro/Micro Stalker AI will consume.
Active
2026-12-19
D009 — Brief #3 PASS (120 FPS WebGPU corridor/tools); dispatch Brief #4 (Macro AI Director, Micro Sensor-Constrained Stalker AI, 4s Mimicry, Telemetry & Playwright Bot) to gemini-4-hydrogen-medium
Splitting Stalker AI and Playwright bot into two separate briefs
Brief #3 nailed the brutalist poured-concrete aesthetic, green-phosphor parabolic scope, and Relay 4B loop at 120 FPS (13-24 draw calls, 0 errors). Shipping the two-layer Alien: Isolation-style Stalker AI, 4-second mimicry, IndexedDB telemetry, and automated Playwright vertical-slice test together completes Milestone 1 cleanly in one pass.
Active
2026-12-19
D010 — Milestone 1 Vertical Slice SIGNED OFF (Brief #4 PASS); dispatch Brief #5 (Milestone 2 Alpha: full 5-hour shift, 4C/4D/4B, Decoy Chimes, 04:00 Betrayal, 05:00 Bleak Ending & Meta-Persistence) to gemini-4-hydrogen-medium
Expanding art/Blender assets before completing the playable story arc
Brief #4 passed all acceptance gates (120 FPS WebGPU, 11 draw calls, live Macro/Micro Stalker AI HUD, caption overlap fixed, Playwright vertical-slice bot passed in 31.8s with 0 errors). Locking the complete playable 23:45-05:00 narrative loop, complicity twist, Ironman mode, and meta-persistence in Alpha ensures end-to-end emotional pacing is verifiable before Milestone 3 art/audio polish.
Active
2026-12-19
D011 — Milestone 2 Alpha SIGNED OFF (Brief #5 PASS); dispatch Brief #6 (Milestone 3 Polish: Poly Haven CC0 PBR Textures via scripts/fetch-assets.ps1, Blender 5.1.1 Hero GLB Props + gltf-transform, ASSETS.md SHA256 Auto-Ledger, Dawn Lobby Glass-Door Polish, Quality Tiers & PWA) to gemini-4-hydrogen-medium
Scraping unverified audio URLs; shipping procedural-only flat textures
Brief #5 passed all Alpha gates (2/2 Playwright E2E suites in 30.9s, 0 errors, 261.69 kB gzip). Upgrading to verified Poly Haven CC0 1K PBR concrete/metal textures (WebP-compressed), headless Blender 5.1.1 hero GLBs optimized with gltf-transform, automated SHA256 ledgering in ASSETS.md, Dawn Lobby architectural polish, and 3-tier DRS/PWA caching delivers ship-ready indie production value while keeping bundle size lean for GitHub Pages.
Active
2026-12-19
D012 — Milestone 3 Final Production Release (v1.0.0) SIGNED OFF (Brief #6 PASS); authorize GitHub Pages publish
Further asset passes before v1.0.0 release
Brief #6 passed all visual, performance, licensing, and E2E gates: 47 modules, 0 TS errors, 292.98 kB gzip, 9 verified Poly Haven CC0 WebP PBR maps + 3 Blender 5.1.1 gltf-transform hero GLBs (all SHA256-logged in ASSETS.md, unverified audio packs blocked), polished rain-streaked Dawn Lobby entrance doors, 3 Quality Tiers + DRS, PWA manifest/SW, and 2/2 Playwright E2E tests passed in 32.0s with 0 console/404 errors.
Active
2026-12-19
D013 — End-to-End v1.0.0 Audit Complete; Dispatch Brief #7 (v1.0.1 Spec-Parity & Hardening)
Shipping v1.0.0 as-is without fixing spec gaps
Full audit of commit e3d57fd (GitHub + Firecrawl live Pages + Drive specs) passed core horror/WebGPU/HRTF/AI/CC0 gates, but identified 1 functional bug (IndexedDB checkpoints are saved but never restorable across reloads), 1 PWA stale-HTML cache risk (sw.js cache-first on index.html), 5 spec-parity omissions (key remapping, Gamepad/touch controls, separate Ambience/SFX/Voice sliders, Motion Vignette toggle & subtle film-grain/chromatic-aberration post-FX), and repo hygiene gaps (package.json "latest" deps, missing README.md/LICENSE, committed raw assets/screenshots). Brief #7 resolves all items cleanly in one pass.
Active
2026-12-19
D014 — Upgrade Audio Pipeline with 8 Verified BigSoundBank CC0 1.0 Real Foley & Ambience Recordings (Folded into Brief #7)
Keeping 100% synthetic Web Audio oscillators; shipping unverified Earshot/Real SFX packs
BigSoundBank (CC0 1.0, no attribution required) was approved in 02_RESEARCH_DIGEST.md and TDD §4.4, but omitted from Brief #6's fetch-assets.ps1. Firecrawl Alexandria verified 8 studio recordings (s1019 rain, s1318 concrete footsteps, s1159 door handle creak, s0320 glass door knock, s0095 metal fire-door knock, s0570 cassette deck, s2157 voice tape rewind, s2195 close-mic breathing). Wiring them as trimmed/loudnorm .ogg samples layered with ProceduralFoley.ts fallback dramatically elevates visceral realism while keeping Earshot/Real SFX properly blocked until licensed.
Active
2026-12-19
D015 — v1.0.1 (commit 32cdd4c) Full Audit Complete; Issue v1.0.2 Hardening Plan (Briefs #8A–#8C)
Declaring v1.0.1 final commercial release without VO, Stalker GLB, CI E2E, or input parity
Live smoke test confirmed exact main deploy (index-CyU4OEkK.js), 20/20 SHA256 & HTTP 200 assets (including all 8 BigSoundBank CC0 .ogg files = 367.3 KB), working AudioContext unlock, WebGL2 fallback, and SW quiet-hours-v5. Remaining P1 gaps (VO for tape logs/911 plea, rigged Stalker GLB, Gamepad Hold-Breath & Touch Decoy/Breath, cross-platform Playwright/CI audio guards, README BigSoundBank credits, loader/error UI) are scoped into dependency-ordered Briefs #8A–#8C in FIX_PLAN.md.
Active
