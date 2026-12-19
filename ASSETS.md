# ASSETS.md — Asset & License Ledger

All external assets MUST be verified before entering `public/assets/`. Procedural/code-generated assets are authored in-repo (MIT/project-owned).

| Asset ID | Category | Source | License | Verified? | SHA256 | Notes |
|---|---|---|---|---|---|---|
| `proc_booth_geo` | 3D Geometry | Procedural TypeScript / Blender 5.1.1 CLI | Original (Project) | Yes | N/A (code) | Modular basement booth & 4th-floor corridor |
| `proc_dread_worklet` | Audio (Synth) | Procedural `AudioWorklet` (`src/audio/dread-worklet.ts`) | Original (Project) | Yes | N/A (code) | 30–80 Hz drone, 60 Hz hum, room tone, tape hiss |
| `dirty_concrete_diff` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `dc7785e0bf7af5f9b373e384a5f00f0b70d2d6ff309244d0f32fd95a7b67d97e` | public/assets/textures/dirty_concrete_diff.webp (512x512 WebP, 54.9 KB) |
| `dirty_concrete_nor_gl` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `2ab2502bde0c695e4b06666b65fe25256105c0e8733d57e4a174a3dd7948f955` | public/assets/textures/dirty_concrete_nor_gl.webp (512x512 WebP, 61.3 KB) |
| `dirty_concrete_rough` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `e99c56d0406c916b287e7641bfe4d5f1d021b656999ed5d2aea763ff929a071c` | public/assets/textures/dirty_concrete_rough.webp (512x512 WebP, 13.5 KB) |
| `rough_concrete_diff` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `f9a9674aba52a5ecab1a912e2e0cb462eaa743c76110b1f9602f12c99296175c` | public/assets/textures/rough_concrete_diff.webp (512x512 WebP, 70.9 KB) |
| `rough_concrete_nor_gl` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `54de07c3ec8ca946641b16e69456d7c5fbae96cb2565eb1e34ba205e131e9f11` | public/assets/textures/rough_concrete_nor_gl.webp (512x512 WebP, 112.3 KB) |
| `rough_concrete_rough` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `1642a2a47936565d900ad2450d7df2a89fa9ac2fa482a21237d85ba35c9e2d70` | public/assets/textures/rough_concrete_rough.webp (512x512 WebP, 13 KB) |
| `rusty_metal_02_diff` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `aa153f03ccb2ff960d8b958453acaadac578fc5e1006743ed9f722ea290b4c8a` | public/assets/textures/rusty_metal_02_diff.webp (512x512 WebP, 47.9 KB) |
| `rusty_metal_02_nor_gl` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `e47a2983d825735cbead67be310e2d4a448cea18f3d38edbce6d30206bc3af8f` | public/assets/textures/rusty_metal_02_nor_gl.webp (512x512 WebP, 5.6 KB) |
| `rusty_metal_02_rough` | PBR Texture | https://polyhaven.com/ | CC0 1.0 | Yes | `744247029375e63776dcc527c81ca91c4fcc5bcab730fcdb94ea73573cd0a726` | public/assets/textures/rusty_metal_02_rough.webp (512x512 WebP, 13.3 KB) |
| `dynamo_flashlight` | 3D Hero Prop | Blender 5.1.1 (tools/blender/generate_hero_props.py) | Original (Project) | Yes | `7990949c025f4da9f6700990f19e4cdb98314af3e05e5d984ea87738409ce024` | public/assets/models/dynamo_flashlight.glb (gltf-transform meshopt, 8 KB) |
| `relay_box` | 3D Hero Prop | Blender 5.1.1 (tools/blender/generate_hero_props.py) | Original (Project) | Yes | `9aa7e9091ec83fe3d64cb48c70a81356c9f530dd384c61849ad639042f2bf361` | public/assets/models/relay_box.glb (gltf-transform meshopt, 6.4 KB) |
| `tape_deck` | 3D Hero Prop | Blender 5.1.1 (tools/blender/generate_hero_props.py) | Original (Project) | Yes | `352132a27f29304a2ca499fdcb3c07f4382cdc312cf63882a63c854882c285bd` | public/assets/models/tape_deck.glb (gltf-transform meshopt, 13.9 KB) |
| `ext_earshot_sfx` | Audio (SFX) | https://nicholasjudy567.itch.io/the-designers-choice-earshot/purchase | **UNVERIFIED** (`License.txt` not yet read) | **NO** | N/A | **BLOCKED** from `public/` until `License.txt` is inspected |
| `ext_real_sfx` | Audio (SFX) | https://www.aistorehub.in/topics/sound-effects | **UNVERIFIED** | **NO** | N/A | **BLOCKED** from `public/` until license verified |
