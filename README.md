# QUIET HOURS

**QUIET HOURS** is a first-person psychological and narrative browser horror game set during an overnight acoustic telemetry shift (23:45–05:00) in Block 14 of the condemned Mercer Annex. Built with TypeScript, Vite, Three.js (`three/webgpu` with WebGL2 fallback), and procedural Web Audio HRTF spatial synthesis.

- **Live Deployment:** https://itsrudraksh.github.io/quiet-hours/
- **License:** MIT (`LICENSE`)

## Controls

| Action                    | Keyboard / Mouse             | Gamepad                 | Touch            |
| ------------------------- | ---------------------------- | ----------------------- | ---------------- |
| Move                      | `W` `A` `S` `D` (remappable) | Left Stick              | Left Virtual Pad |
| Look                      | Mouse                        | Right Stick             | Right Drag Zone  |
| Sprint / Crouch           | `Shift` / `C` (remappable)   | `B` / `Circle` (crouch) | `CROUCH` button  |
| Hold Breath               | `Space`                      | `L3` / `Y` (`Triangle`) | `BREATH` (hold)  |
| Interact / Calibrate      | `E` (remappable)             | `A` / `Cross`           | `USE` button     |
| Dynamo Flashlight / Crank | `F` (remappable) / `R`       | `X` / `Square`          | `LIGHT` button   |
| Parabolic Acoustic Scope  | Hold `RMB`                   | `LB` / `L2`             | `SCOPE` toggle   |
| Acoustic Decoy Chime      | `Q` (remappable)             | `RB` / `R2`             | `DECOY` button   |
| Pause / Telemetry HUD     | `Esc` / `F3`                 | `Start`                 | `PAUSE` button   |

Keybindings can be customized and reset in the Pause menu.

## Safety & Accessibility Features

- **WCAG 2.3.1 Photosensitivity Compliance:** All lighting and visual effects are strictly capped at `<= 3` flashes/sec.
- **Audio Protection:** Master, Ambience, SFX, and Voice volume buses routed through a mandatory **-1 dBFS brickwall limiter**.
- **Comfort Toggles:** Adjustable FOV (`65°–95°`), Head-Bob toggle, Motion Vignette comfort tunneling, Quality Tier / DRS, and Directional Closed Captions.
- **Non-Destructive Meta-Persistence:** Local IndexedDB (`quiet_hours_db`) only—never accesses user files, camera, or microphone.

## Local Development

```bash
npm install
npm run dev
```

### Verification & Build

```bash
npm run typecheck
npm run build
npx playwright test
```

## Asset Credits

All runtime assets are verified in `ASSETS.md`:

- **PBR Concrete & Metal Textures:** [Poly Haven](https://polyhaven.com/) (`CC0 1.0`) — `dirty_concrete`, `rough_concrete`, `rusty_metal_02`.
- **3D Hero Props & Geometry:** Original project assets (`dynamo_flashlight.glb`, `relay_box.glb`, `tape_deck.glb`) generated in Blender.
- **Audio:** [BigSoundBank](https://bigsoundbank.com/) (`CC0 1.0`, 8 recordings: `s1019`, `s1318`, `s1159`, `s0320`, `s0095`, `s0570`, `s2157`, `s2195`) + procedural Web Audio API (`AudioWorkletNode` + `ConvolverNode` + `PannerNode` HRTF).
