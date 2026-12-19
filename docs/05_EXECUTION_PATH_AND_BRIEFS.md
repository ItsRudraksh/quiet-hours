# 05 — Execution Path Decision & First Executor Briefs

## 1. Execution Path Decision: **Hybrid (Path B-Primary + Cloud QA/Design)**

- **Local Executors (`agy` on Rudraksh's RTX 3050 Laptop — Primary Build Loop):**
  - Local machine has **Node v24.12.0**, **Blender 5.1.1**, **FFmpeg**, **PowerShell 7.7.1**, and an **NVIDIA RTX 3050 Laptop (4 GB VRAM)**—far superior to the ephemeral Cloud VM (`node v18`, no GPU, no Blender, no Playwright).
  - Running `agy` locally lets us verify real 1080p/60fps GPU rendering, real WebGPU shaders, real HRTF headphone audio, and Playwright visual screenshots immediately.
- **Cloud Director/Judge (Gemini 4 Neon — Architecture, Research, Asset/License Audit & Visual Critique):**
  - Owns the Game Bible, TDD, `GEMINI.md`, Drive source-of-truth sync (`MEMORIES.md`, `DECISIONS.md`), procedural specs, and Director/Judge reviews of every evidence zip returned from the laptop.
- **Model Selection Gate:** Before selecting between Gemini Helium (standard `agy`) and Gemini 4 Hydrogen (Orchestrator mode), Rudraksh must run `agy models` and paste the output back to the Director.

---

## 2. Ready-to-Paste Executor Briefs

### BRIEF #1 — Project Scaffold, Safety Splash & WebGPU/WebGL2 Renderer Boot
*(Suggested thinking level: **medium** | Paste verbatim into `agy` inside `C:\Coding\horror-game`)*

```text
OBJECTIVE:
Scaffold the QUIET HOURS TypeScript + Vite + Three.js project inside C:\Coding\horror-game, implementing:
1. package.json, tsconfig.json, vite.config.ts (Three.js latest with three/webgpu + WebGL2 fallback, Playwright devDependency).
2. The Player-Safety & Audio Calibration Splash Screen (content warning, headphone recommendation, WCAG 2.3.1 <=3 flashes/sec notice, FOV slider 65-95, Head-Bob toggle, Master Volume slider, Closed Captions toggle, and "BEGIN SHIFT — 23:45" button).
3. Renderer bootstrap (src/render/Renderer.ts) that initializes WebGPURenderer with automatic WebGL2 fallback, ACESFilmicToneMapping, exponential fog, and a real-time performance telemetry overlay toggleable via F3 (FPS, draw calls, triangles, active backend WebGPU/WebGL2).
4. A playable first-person camera rig (Pointer Lock + WASD + mouse look + Escape pause menu) inside a greybox Basement Telemetry Booth (4m x 3.5m x 2.6m) with a desk, glowing amber CRT monitor canvas, and a frosted-glass stairwell door.

FILES IN SCOPE:
- package.json, tsconfig.json, vite.config.ts, index.html
- src/main.ts
- src/ecs/Loop.ts
- src/render/Renderer.ts
- src/level/BasementBooth.ts
- src/ui/SafetySplash.ts, src/ui/PauseMenu.ts, src/ui/DebugHud.ts
- src/persistence/SettingsStore.ts (IndexedDB)

FILES OUT OF SCOPE:
- Do NOT touch GEMINI.md, MEMORIES.md, DECISIONS.md, ASSETS.md, docs/, scripts/, or .agents/.
- Do NOT implement the 4th-floor corridor, Stalker AI, or external GLB loading yet (those are Brief #2 and #3).

ACCEPTANCE TESTS:
1. `npm run build` succeeds with 0 TypeScript errors and 0 Vite warnings/errors.
2. Opening the dev/preview server renders the Safety Splash cleanly at 1920x1080 with zero console errors.
3. Clicking "BEGIN SHIFT — 23:45" hides the splash, locks pointer, and renders the lit Basement Telemetry Booth at >= 60 FPS with <= 40 draw calls.
4. Pressing F3 displays active renderer backend (WebGPU or WebGL2), FPS, and draw calls.
5. Reloading the page preserves FOV/Head-Bob/Volume/Caption settings from IndexedDB.

VERIFICATION COMMAND:
npm run build && npx tsc --noEmit

STOP CONDITIONS:
- Stop immediately if WebGPURenderer import path fails in the installed Three.js version; check node_modules/three/package.json exports and fix cleanly without downgrading to legacy WebGL1.
- Stop and report if npm install fails due to network/proxy issues.
- Minimal diffs only; no unrequested refactors or third-party UI frameworks (use clean vanilla HTML/CSS for diegetic UI).
```

---

### BRIEF #2 — Web Audio HRTF Engine, AudioWorklet Drone & 30-Second Cold Open Sequencer
*(Suggested thinking level: **medium** | Run AFTER Brief #1 passes Director/Judge review)*

```text
OBJECTIVE:
Build the procedural Web Audio HRTF engine and the complete 30-second Basement Cold Open sequence for QUIET HOURS:
1. src/audio/AudioEngine.ts: Web Audio context unlocked on splash click; Master Bus with mandatory brickwall DynamicsCompressorNode limiter (-1 dBFS, ratio 20:1); HRTF PannerNode helper; ConvolverNode with procedurally generated concrete/booth impulse responses; wall-occlusion low-pass BiquadFilterNode.
2. src/audio/dread-worklet.ts (AudioWorkletProcessor): Generates 45 Hz + 62 Hz sub-bass dread bed, 60 Hz fluorescent ballast hum, and subtle tape hiss (-24 dB baseline).
3. src/narrative/ColdOpen.ts: Implements the exact 30-second sequence:
   - [00:04-00:10] Ambient booth baseline + CRT oscilloscope live waveform + prompt "[E] Log Shift Check-In on Tape Deck".
   - [00:10-00:16] Pressing [E] triggers procedural tape-deck click + synthesized/WebSpeech or procedural formant check-in cue with synchronized CRT waveform & directional subtitle: `[TAPE DECK] "Operator 04. Floor four relays online. Building empty."`
   - [00:16-00:20] Hard-cut to wrong silence (-42 dB room tone) for 3.5 seconds; MIC 04B oscilloscope spikes.
   - [00:20-00:26] HRTF-spatialized wet breath + distorted mimicry whisper positioned behind the player's right shoulder (outside the stairwell door) + directional caption `[BEHIND RIGHT — WHISPER: "...building empty."]`.
   - [00:26-00:30] Smooth animation of the stairwell doorknob depressing 45 degrees, pausing 2.0s, and releasing silently + metallic latch Foley + CRT alert: `RELAY 4B PHASE DRIFT — BREAKER TRIP IN 01:30`.

FILES IN SCOPE:
- src/audio/AudioEngine.ts, src/audio/dread-worklet.ts, src/audio/ProceduralFoley.ts
- src/narrative/ColdOpen.ts
- src/ui/Captions.ts
- Minimal wiring in src/main.ts and src/level/BasementBooth.ts (doorknob pivot + CRT canvas hook).

FILES OUT OF SCOPE:
- Do NOT touch GEMINI.md, docs/, scripts/, .agents/, or add unverified external audio downloads.

ACCEPTANCE TESTS:
1. `npm run build && npx tsc --noEmit` exits 0.
2. Cold open executes cleanly from start to 00:30 with zero AudioContext errors and zero clipping (limiter active).
3. Directional captions match every audio beat.
4. No full-screen flashes > 3 Hz (WCAG 2.3.1 compliant).

VERIFICATION COMMAND:
npm run build && npx tsc --noEmit

STOP CONDITIONS:
- Stop if AudioWorklet bundling fails in Vite; use Vite's `new URL('./dread-worklet.ts', import.meta.url)` pattern.
- Do not add jump-scare scream audio or full-screen white flashes.
```
