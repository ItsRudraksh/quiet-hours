# MEMORIES.md — QUIET HOURS Project State

**Last Updated:** 2026-12-19  
**Source of Truth:** Google Drive `HORROR-GAME` (`1mEDJhECr55w6vza8eYGcBZVQwl9eiFth`)

## Active State

- **Phase:** Milestone 1 Vertical Slice SIGNED OFF (Brief \#4 PASS) \-\> Executing Brief \#5 (Milestone 2 Alpha: Full 5-Hour Shift, Apartments 4C/4D/4B, Acoustic Decoy Chimes, 04:00 Safe-Room Betrayal, 05:00 Bleak Ending, Ironman Mode & Non-Destructive Meta Persistence) using `gemini-4-hydrogen-medium`.
- **Chosen Concept:** _QUIET HOURS_ (Overnight acoustic-monitoring contractor trapped in condemned Block 14; 4-second voice-mimicry Stalker; non-redemptive retroactive complicity ending).
- **Locked Stack:** TypeScript \+ Vite \+ Three.js (`three/webgpu` \+ WebGL2 fallback \+ TSL) \+ Custom ECS \+ Web Audio HRTF/AudioWorklet \+ IndexedDB \+ PWA.
- **Execution Path:** Hybrid (Local `agy` executors on RTX 3050 Laptop \+ Cloud Director/Judge).
- **Active Skills (8):** `threejs-fundamentals`, `threejs-lighting`, `threejs-postprocessing`, `threejs-performance`, `threejs-asset-pipeline`, `ai-behavior-trees-utility-ai`, `audio-design`, `blender-export`.

## Verified Environment Facts

- Local PC: Lenovo IdeaPad Gaming 3 15ACH6 (Ryzen 5 5600H, 13.86 GB RAM, RTX 3050 4 GB \+ Radeon iGPU, Win 11 build 26300).
- Local Tools Verified (`tools.txt`): PowerShell 7.7.1, Node v24.12.0, npm 11.6.2, Blender 5.1.1, FFmpeg, Git 2.56.1, Python 3.14.4.
- Cloud VM: Outbound network ON; used for research, packaging, and Drive sync.
- **Bootstrap Status:** `horror-game-bootstrap.zip` extracted to `C:\Coding\horror-game` and `scripts\bootstrap.ps1` ran successfully (2026-12-19).
- **Verified agy models:** `gemini-helium-low`, `gemini-helium-medium`, `gemini-helium-high`, `gemini-helium-xhigh`, `gemini-4-hydrogen-low`, `gemini-4-hydrogen-medium`, `gemini-4-hydrogen-high`, `gemini-4-hydrogen-xhigh`.
- **Model Routing (D006):** `gemini-helium-medium` for standard coding/scaffolding, `gemini-helium-low` for mechanical edits, `gemini-4-hydrogen-medium` for complex AI/WebGPU/AudioWorklet systems.
- **Brief \#1 Verification (2026-12-19):** `tsc --noEmit` passed (0 errors), Vite v8.4.4 build succeeded in 246ms (227.51 kB gzipped), 24 draw calls, 1,507 triangles. Visual critique flagged 3 items folded into Brief \#2: (a) Safety Splash canon header ('ST. JUDE ANNEX' \-\> 'BLOCK 14, MERCER ANNEX'), (b) flat greybox walls/frosted door glass need procedural grime/concrete textures \+ reel-to-reel tape deck prop, (c) F3 screenshot showed WebGL2 @ 1 FPS (likely software headless capture or per-frame canvas stall; audit in Brief \#2).
- **Brief \#2 Verification (2026-12-19):** PASS. Hardware WebGPU locked at 120 FPS (8.3 ms frame time), 31 draw calls, 2,317 triangles, 0 console/page errors, Vite build 349ms (234.09 kB gzip \+ 1.21 kB dread-worklet bundle). Frosted door grime, reel-to-reel deck, CRT MIC 04B spike, and directional captions all visually approved. One minor visual tweak folded into Brief \#3: replace repeating sinusoidal wall pattern with organic damp poured-concrete noise.
- **Brief \#3 Verification (2026-12-19):** PASS. Hardware WebGPU locked at 120 FPS (8.3 ms), 13-24 draw calls, 1,247-1,545 triangles, 0 TS errors, Vite build 318ms (244.64 kB gzip). Poured-concrete texture fix, brutalist 4th-floor corridor, taped 4B door, green-phosphor Parabolic Acoustic Scope, and Relay 4B calibration all visually approved. One minor CSS tweak folded into Brief \#4: raise `Captions.ts` bottom offset so it never overlaps the bottom-left Dynamo/Breath status strip.
- **Brief \#4 / Milestone 1 Verification (2026-12-19):** PASS & SIGNED OFF. Hardware WebGPU locked at 120 FPS (8.3 ms), 11 draw calls, 999 triangles, 0 TS errors, Vite build 374ms (252.94 kB gzip). Macro Director MENACE (0.43) \+ Micro Stalker (INVESTIGATE_SOUND) live on F3 HUD; caption overlap fixed; automated Playwright vertical-slice test passed (1 passed, 31.8s, 0 console/page errors).

## Open Questions / Pending User Gates

1. **Brief \#5 Execution (Milestone 2 Alpha):** User to run Brief \#5 in `agy` with `gemini-4-hydrogen-medium`, run full build \+ Playwright Alpha E2E test \+ `capture-evidence.ps1`, and upload the evidence zip for Milestone 2 Alpha review.
2. **Earshot SFX & Real SFX Licenses:** Remain unverified and blocked from `public/assets/` until inspected.
3.
