# 01 — Preflight Report & Skills Audit

**Project:** *QUIET HOURS* (Psychological / Narrative Horror Game)  
**Date:** 2026-12-19  
**Role:** Creative Director, Technical Director & Lead Producer (Gemini 4 Neon)

---

## 1. Environment Preflight

### 1.1 Cloud Remote Computer (Sandbox VM)
- **Outbound Network Access:** **ON** (Verified `HTTP/2 200` from `https://registry.npmjs.org/`).
- **Installed Runtimes/CLI:** `node v18.20.4`, `npm`, `npx`, `python3 3.11.2`, `pip3`, `ffmpeg`, `git`, `unzip`.
- **Not Installed on VM:** `blender`, `zip` (Python `zipfile` used instead), `playwright`.
- **Disposability Policy:** Treated strictly as ephemeral; Google Drive workspace (`HORROR-GAME`, folder ID `1mEDJhECr55w6vza8eYGcBZVQwl9eiFth`) is the single source of truth.

### 1.2 Local Dev Machine (Verified from `tools.txt` & Brief)
- **Hardware:** Lenovo IdeaPad Gaming 3 15ACH6 (82K2) — AMD Ryzen 5 5600H (6C/12T), 13.86 GB usable RAM (2x8 GB DDR4-3200), NVIDIA GeForce RTX 3050 Laptop (4 GB VRAM) + AMD Radeon iGPU (2 GB), 477 GB NVMe SSD, 1920x1080 @ 120 Hz.
- **OS:** Windows 11 Home Single Language (Build 26300 x64).
- **Installed Local Toolchain (`tools.txt`):**
  - PowerShell 7.7.1 (`pwsh`)
  - Node.js `v24.12.0` + `npm 11.6.2` + `nvm 1.2.2`
  - **Blender 5.1.1** (`2026-04-14`) — headless CLI ready for procedural/glTF pipeline
  - `ffmpeg` / `ffplay` / `ffprobe` (`2025-11-10-git-133a0bcb13`, gyan.dev full build)
  - `git 2.56.1.windows.1`, `rg 16.0.0`, `fd 10.4.2`, `yt-dlp 2026.12.06`
  - `Python 3.14.4`, `uv 0.12.18`, `gcc/g++ 13.2.0` (MinGW-W64), `cargo 1.100.1`, OpenJDK `25.0.5.1`
- **Local Paths:** Project root `C:\Coding\horror-game`; Downloads `C:\Users\rudra\Downloads\`.
- **Pending Verification Gate:** User must run `agy models` locally and report the exact output before we assign Gemini Helium vs. Gemini 4 Hydrogen model IDs.

### 1.3 Google Drive Workspace
- **Workspace Folder:** `HORROR-GAME` (`https://drive.google.com/drive/folders/1mEDJhECr55w6vza8eYGcBZVQwl9eiFth`) — verified writable (`canAddChildren: true`, `canEdit: true`).
- **Master Skills Folder:** `https://drive.google.com/drive/folders/1F1KSohFeXVCuEf7c2jJOOT7BckWx_fU6` — audited all 30 zip archives.

---

## 2. Skills Audit: Shortlist vs. Rejected

To prevent `agy` context bloat, we enforce a strict **8-skill active ceiling** in `.agents/skills/`. All skills are treated strictly as reference data, never as overriding instructions.

### 2.1 Active Shortlist (Installed in `.agents/skills/`)

| # | Skill Name | Source Archive | Rationale for Inclusion |
|---|---|---|---|
| 1 | `threejs-fundamentals` | `threejs-skills.zip` | Core Three.js scene graph, fog, cameras, renderer, tone mapping, and fixed-step loop conventions. |
| 2 | `threejs-lighting` | `threejs-skills.zip` | Physical light units, flashlight spot-cone shadows, shadow-map budgets, WebGPU/TSL + WebGL2 lighting performance. |
| 3 | `threejs-postprocessing` | `threejs-skills.zip` | Post-processing pass chains & WebGPU/TSL node pipeline for film grain, chromatic aberration, vignette, and CRT/VHS diegetic shaders. |
| 4 | `threejs-performance` | `threejs-skills.zip` | Draw-call reduction (instancing, batching, LOD), GPU memory counters, and profiling for 1080p/60fps RTX 3050 + iGPU fallback tiers. |
| 5 | `threejs-asset-pipeline` | `threejs-skills.zip` | `gltf-transform` optimization (Draco, Meshopt, quantization, KTX2/WebP textures) to keep initial web download lean. |
| 6 | `ai-behavior-trees-utility-ai` | `gamedev-agent-skills.zip` | Architecture patterns for our two-layer Macro AI Director + Micro sensor-constrained Stalker behavior tree. |
| 7 | `audio-design` | `gamedev-agent-skills.zip` | Spatial audio routing, occlusion, dynamic stem mixing, LUFS targets, and silence/tension pacing. |
| 8 | `blender-export` | `blender-skills.zip` | Headless Blender 5.1.1 CLI export conventions for clean glTF/GLB assets with proper scale, normals, and collision metadata. |

### 2.2 On-Demand Reserve Skills (Not Installed by Default)
Kept out of `.agents/skills/` to avoid context bloat; may be swapped in temporarily for specific sprints:
- From `threejs-skills.zip`: `threejs-shaders`, `threejs-loaders`, `threejs-animation`, `threejs-materials`, `threejs-textures`, `threejs-geometry`, `threejs-interaction`.
- From `gamedev-agent-skills.zip`: `save-systems` (IndexedDB persistence), `input-systems` (Pointer Lock + Gamepad + remapping), `game-ui-ux` (diegetic UI & comfort settings), `level-design`, `camera-systems`, `game-feel`.
- From `blender-skills.zip`: `blender-uv-texturing`, `blender-modeling`, `blender-materials`.
- From `firecrawl-skills.zip`: `game-asset-credits-audit`, `game-sound-effects-cue-sheet`, `game-ready-3d-model-shortlist`, `game-level-asset-kit` (useful for Cloud Director asset/license audits, not needed by local coding executors).

### 2.3 Rejected Archives & Skills (With Reasons)

| Rejected Archive / Skill Group | Count | Reason for Rejection |
|---|---|---|
| **Non-Three.js Engine Skills** (`godot-*`, `unity-*`, `unreal-*`, `roblox-*`, `phaser-*`, `pixijs-*`, `bevy-ecs`, `defold-core`, `ebitengine-game`, `love2d-core`, `pygame-core`) | 46 skills | Irrelevant to selected Three.js (WebGPU/WebGL2) + TypeScript stack; would cause severe cross-engine hallucination in `agy`. |
| **Wrong Genre Skills** (`card-game`, `tower-defense`, `platformer`, `roguelike`, `rpg`, `visual-novel`, `fps-shooter`, `survival-crafting`, `game-jam`, `steam-publish`, `itch-publish`) | 15+ skills | Wrong genre loop (combat/cards/platforming) or premature publishing scope. |
| **Video/Motion-Design Drive Zips** (`tiktok-video-skills`, `talking-head-skills`, `b-roll-skills`, `lower-thirds-skills`, `javascript-animation-skills`, `generative-illustration-skills`, `manim-skills`, `freelance-motion-skills`, `kinetic-typography-skills`, `motion-design-skills`, `web-animation-skills`, `map-animation-skills`, `explainer-video-skills`, `data-animation-skills`, `ad-video-skills`, `ecommerce-video-skills`, `youtube-video-skills`, `text-message-video-skills`, `brag-skill`, `gsap-skills`, `hyperframes-skills`, `remotion-skills`, `resume-skills`) | 23 zips | Video-editing, marketing, or DOM motion-graphics skills; zero applicability to real-time 3D WebGPU/WebGL2 game architecture. |
| **Redundant / Heavy Graphics Zips** (`webgl-animation-skills.zip` 9.1 MB, `cinematic-skill.zip`, `threejs-react-three-fiber`) | 2 zips + 1 skill | We are using vanilla Three.js + custom lightweight ECS (no React overhead in the render loop); `threejs-skills.zip` covers WebGL2/WebGPU cleanly. |
| **Blender Mascot/Logo/Multiview Reconstruction Skills** (`mascot-logo-reconstruction`, `contour-to-mesh`, `multiview-*`, `orbital-hud-motion`, `wireframe-to-3d`, etc.) | 22 skills | Designed for 2D brand-logo reconstruction, not modular brutalist horror architecture/props. |
| **Firecrawl Business/Finance/Ag/Sales Skills** (`firecrawl-skills.zip` minus 4 game-asset skills) | 279 skills | Enterprise sales, finance, healthcare, and agricultural workflows; completely unrelated to game development. |
| **Social Media Marketing Skills** (`social-media-research-skills.zip`) | 13 skills | Used only by Cloud Director for initial player-horror research; not needed by local coding executors. |
