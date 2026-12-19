# 04 — Technical Design Document (TDD): *QUIET HOURS*

**Target Baseline:** 1080p @ 60 FPS on NVIDIA RTX 3050 Laptop (4 GB VRAM) + 720p/1080p @ 30–60 FPS on integrated GPUs via Dynamic Resolution Scaling & 3 Quality Tiers.

---

## 1. Tech Stack Decision Matrix

Each candidate evaluated on 6 weighted criteria (1–5 scale, max weighted score = 100):

| Engine / Stack | Zero-Install Web (25%) | WebGPU + Perf (20%) | Audio HRTF/Worklet (15%) | Bundle Size & Load (15%) | AI-Agent Velocity (15%) | Tooling / QA (10%) | **Weighted Score** |
|---|---|---|---|---|---|---|---|
| **Three.js (`three/webgpu` + WebGL2) + TS + Vite + Custom ECS** | 5 | 5 | 5 | 5 | 5 | 5 | **100** |
| **Babylon.js + TS + Vite** | 5 | 5 | 5 | 4 | 4 | 4 | **91** |
| **PlayCanvas (Engine-only)** | 5 | 4 | 5 | 4 | 3 | 3 | **84** |
| **Godot 4.7 Web Export** | 4 | 2 *(WebGL2 only)* | 3 | 1 *(39.5MB WASM, COOP/COEP)* | 4 | 3 | **59** |
| **Unity WebGL** | 3 | 3 | 3 | 1 *(heavy runtime/RAM)* | 3 | 3 | **54** |
| **Unreal Engine 5 (Win Native)** | 1 *(fails zero-install)* | 5 | 5 | 1 *(GBs)* | 2 | 2 | **49** |
| **Custom C++ (WASM/SDL3)** | 4 | 4 | 3 | 4 | 2 | 3 | **69** |

**DECISION:** **TypeScript + Vite + Three.js (`three/webgpu` with automatic WebGL2 fallback & TSL shaders) + Custom Lightweight ECS + Web Audio API (`PannerNode` HRTF + `ConvolverNode` + `AudioWorklet`) + IndexedDB + PWA**.
- *Why:* Instant zero-install browser launch (<15 MB initial vertical-slice payload), native WebGPU on Chrome/Firefox/Safari 2026 with seamless WebGL2 fallback, zero-latency Web Audio spatialization, trivial Playwright headless testing, and maximum code quality from `agy` executors.

---

## 2. Architecture Overview

### 2.1 Custom Lightweight ECS (`src/ecs/`)
- **Fixed-Timestep Simulation (`60 Hz`, `dt = 1/60`)** decoupled from variable-rate `requestAnimationFrame` rendering with transform interpolation.
- **Core Systems:**
  1. `InputSystem`: Pointer Lock mouse look, WASD/Sprint/Crouch/BreathHold/Flashlight/ParabolicScope, Gamepad API polling, full key-remap table stored in IndexedDB.
  2. `PhysicsCollisionSystem`: Lightweight AABB + Capsule-vs-Mesh BVH (`three-mesh-bvh` or clean grid/box colliders for corridors/doors) — zero heavy WASM physics engine bloat.
  3. `AudioEngine` (`src/audio/`):
     - Master Bus → `DynamicsCompressorNode` (brickwall safety limiter at `-1 dBFS`, ratio `20:1`) → `GainNode` (Master Volume).
     - Spatial Bus → `PannerNode` (`panningModel: 'HRTF'`, `distanceModel: 'inverse'`) per sound emitter + raycast-driven low-pass `BiquadFilterNode` for wall/door **acoustic occlusion**.
     - Reverb Bus → `ConvolverNode` with procedural impulse responses (Concrete Corridor, Cramped Booth, Tiled Bathroom).
     - Procedural Synth (`AudioWorkletNode`) → 30–80 Hz sub-bass dread drone, fluorescent 60 Hz hum, tape-hiss noise floor, and real-time voice-mimicry pitch/formant buffer playback.
     - Target Mix: Ambience bed `-26 LUFS` to `-22 LUFS`; dialogue/mimicry `-16 LUFS`; peak stingers `-12 LUFS` (hard-limited at `-1 dBFS`).
  4. `DirectorAndStalkerAI` (`src/ai/`):
     - **Macro Director:** Tracks `menace` (`0..1`), elapsed shift time, player hiding duration, and relay drift timers. Emits high-level sector waypoints (`STALK_SECTOR`, `BACKSTAGE_RETREAT`, `MIMIC_TRIGGER`).
     - **Micro Stalker:** Finite-state + Utility AI (`PATROL`, `INVESTIGATE_SOUND`, `MIMIC_LURE`, `HUNT`, `RETREAT`) operating strictly on a 2D nav-grid (A* pathfinding), sight cone (`70°`, attenuated by darkness & flashlight state), and sound propagation graph (weighted by open/closed doors).
  5. `MetaAndSaveSystem` (`src/persistence/`): IndexedDB schema (`quiet_hours_db`) storing hour checkpoints, Ironman flags, telemetry events, comfort settings, and non-destructive meta-state (`shift_count`, `ending_witnessed`, `last_visit_iso`). Updates `document.title` and dynamic canvas favicon subtly.

---

## 3. Performance Budget & Quality Tiers

| Metric | Target (RTX 3050 4GB — High) | Medium Tier | Low Tier (iGPU / Low-End) |
|---|---|---|---|
| **Resolution / FPS** | 1920x1080 @ 60 FPS | 1920x1080 @ 60 FPS (DRS 0.85x) | 1280x720 @ 30–60 FPS (DRS 0.65x) |
| **Draw Calls** | <= 120 | <= 90 | <= 60 |
| **Active Triangles** | <= 150K | <= 100K | <= 60K |
| **VRAM Texture Budget** | <= 256 MB (KTX2/WebP) | <= 160 MB | <= 96 MB |
| **Dynamic Shadow Lights** | 2 (Flashlight + 1 corridor tube) | 1 (Flashlight only) | 1 (512px shadow map) |
| **Post-Processing** | Film Grain + Vignette + Chromatic Ab + Volumetric Cone | Vignette + Grain | Vignette only |
| **Initial Download (VS)** | <= 15 MB gzipped | <= 15 MB | <= 15 MB |

- **Hybrid GPU Note (Lenovo IdeaPad Gaming 3):** `bootstrap.ps1` includes instructions/checks to pin Chrome/Edge to the NVIDIA RTX 3050 Laptop GPU in Windows Graphics Settings (`High Performance`) so testing does not silently fall back to the AMD Radeon iGPU.

---

## 4. Asset Pipeline

1. **Procedural & Code-Generated First:** Corridor modular walls, doors, flickering fixtures, CRT oscilloscope canvas textures, parabolic waveform HUD, and `AudioWorklet` sub-bass/room-tone/tape-hiss are generated in TypeScript/TSL with zero external download weight.
2. **Headless Blender 5.1.1 CLI (`tools/blender/`):** Python `bpy` scripts generate/process hero props (reel-to-reel tape deck, acoustic relay box, hand-crank flashlight, Stalker silhouette rig) and export to `.glb`.
3. **Optimization CLI (`gltf-transform`):** Every `.glb` passes through `gltf-transform optimize` (Meshopt/Draco compression, KTX2/WebP texture compression, deduplication) before entering `public/assets/models/`.
4. **Audio Pipeline (`ffmpeg`):** All downloaded CC0 SFX (BigSoundBank, verified packs) are normalized to `-24 LUFS` (ambience) / `-14 LUFS` (Foley), trimmed, and encoded to `.ogg` (Opus/Vorbis) + `.mp3` fallback.
5. **License Ledger (`ASSETS.md`):** Every external asset requires source URL, author, license, and SHA256 hash before merge. Unverified licenses are blocked from `public/`.

---

## 5. Folder Structure (`C:\Coding\horror-game`)

```text
C:\Coding\horror-game\
├── GEMINI.md                     # Single root context file for agy
├── MEMORIES.md                   # Project state & open questions (synced to Drive)
├── DECISIONS.md                  # Append-only decision log (synced to Drive)
├── ASSETS.md                     # Asset & license ledger
├── .agents/
│   ├── skills/                   # 8 shortlisted active skills
│   └── workflows/                # Reusable director-review & vertical-slice flows
├── docs/                         # Game Bible, TDD, Research Digest, Briefs
├── scripts/                      # PowerShell 7 (.ps1) bootstrap & evidence capture
├── tools/blender/                # Headless Blender 5.1.1 asset scripts
├── tests/e2e/                    # Playwright headless playtest bot & perf gates
├── public/assets/                # Optimized GLB, KTX2/WebP, OGG audio
└── src/
    ├── main.ts                   # Entry, safety splash, Pointer Lock, renderer init
    ├── ecs/                      # World, fixed-step loop, components
    ├── render/                   # WebGPU/WebGL2 renderer, TSL post-FX, volumetric cone
    ├── level/                    # Modular brutalist booth + 4th-floor corridor + doors
    ├── audio/                    # Web Audio HRTF, occlusion, ConvolverNode, AudioWorklet
    ├── ai/                       # Macro AI Director + Micro Stalker + A* nav-grid
    ├── ui/                       # Diegetic CRT monitors, parabolic scope, captions, safety menu
    ├── persistence/              # IndexedDB saves, telemetry ring-buffer, meta hooks
    └── narrative/                # Cold-open sequencer, audio logs, shift state machine
```

---

## 6. Milestones & Telemetry

- **Milestone 1 — 5-Minute Vertical Slice (Weeks 1–2):** Safety splash → 30-second Basement Cold Open → Stairwell climb → 4th-Floor Corridor with 2 drifting relays → Hand-crank flashlight + Parabolic Scope → Functional Macro/Micro Stalker AI → Playwright headless bot passing 60 FPS & zero-console-error gates.
- **Milestone 2 — Alpha (Weeks 3–4):** Full 5-hour shift (23:45–05:00), Apartments 4A–4D, audio logs, mimicry voice buffer, safe-room betrayal at 04:00, bleak lobby ending, IndexedDB meta-persistence.
- **Milestone 3 — Polish & QA (Week 5):** Blender hero props, full CC0 Foley pass, LUFS mix audit, WCAG 2.3.1 flicker verification, low-end iGPU DRS tuning, PWA offline cache.
- **Local Privacy-Safe Telemetry (IndexedDB Exportable JSON):** Tracks `time_to_first_quit_sec`, `bail_out_room`, `death_coordinates[]` (for heatmap overlay), `menace_curve_samples[]`, `crank_events`, and `fps_p95` / `fps_p05`. Zero third-party analytics servers.

---

## 7. Headless Playwright Playtest-Bot Plan (`tests/e2e/`)
- Launches Vite preview in Chromium with SwiftShader/GPU flags.
- Verifies: (1) Zero uncaught console/page errors; (2) Safety splash renders & unlocks audio/canvas cleanly; (3) Scripted bot completes the 30-second cold open (`[E]` tape check → waits for `MIC 04B` spike → verifies Stalker state transition); (4) Bot navigates corridor waypoints to Relay 4B; (5) Captures 4 keyframe PNGs + `perf.json` (FPS, draw calls, JS heap, load time) for Director/Judge visual critique.
