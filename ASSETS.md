# ASSETS.md — Asset & License Ledger

All external assets MUST be verified before entering `public/assets/`. Procedural/code-generated assets are authored in-repo (MIT/project-owned).

| Asset ID | Category | Source | License | Verified? | SHA256 | Notes |
|---|---|---|---|---|---|---|
| `proc_booth_geo` | 3D Geometry | Procedural TypeScript / Blender 5.1.1 CLI | Original (Project) | Yes | N/A (code) | Modular basement booth & 4th-floor corridor |
| `proc_dread_worklet` | Audio (Synth) | Procedural `AudioWorklet` (`src/audio/dread-worklet.ts`) | Original (Project) | Yes | N/A (code) | 30–80 Hz drone, 60 Hz hum, room tone, tape hiss |
| `ext_bigsoundbank_tbd` | Audio (Foley) | https://bigsoundbank.com/licenses.html | CC0 1.0 / WTFPL / Public Domain | Yes (Policy) | Pending download | Candidate for footsteps, door latch, rain, switches |
| `ext_polyhaven_tbd` | PBR Textures | https://polyhaven.com/ | CC0 1.0 | Yes (Policy) | Pending download | Candidate for wet concrete, peeling paint, metal |
| `ext_quaternius_tbd` | 3D Props | https://quaternius.com/ | CC0 1.0 | Yes (Policy) | Pending download | Candidate for low-poly apartment props |
| `ext_earshot_sfx` | Audio (SFX) | https://nicholasjudy567.itch.io/the-designers-choice-earshot/purchase | **UNVERIFIED** (`License.txt` not yet read) | **NO** | N/A | **BLOCKED** from `public/` until `License.txt` is inspected |
| `ext_real_sfx` | Audio (SFX) | https://www.aistorehub.in/topics/sound-effects | **UNVERIFIED** | **NO** | N/A | **BLOCKED** from `public/` until license verified |
