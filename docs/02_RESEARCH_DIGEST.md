# 02 — Horror Design, Audio & Tech Stack Research Digest

**Project:** *QUIET HOURS* | **Date:** 2026-12-19 | **Length:** Concise 2-Page Synthesis

---

## 1. What Actually Scares Players (Dread vs. Shock Fatigue)

Across player discussions (`r/HorrorGaming`) and high-reach horror design analyses (YouTube & TikTok), one consensus dominates: **cheap jump scares trigger momentary shock fatigue, whereas sustained dread, vulnerability, and violated safety linger for hours.**
- **Player-Cited Benchmarks Without Cheap Jump Scares:** Reddit players consistently rank *Alien: Isolation*, *Amnesia: The Dark Descent*, *Amnesia: The Bunker*, *SOMA*, *Darkwood*, *SIGNALIS*, and *Anatomy* as the most genuinely terrifying games precisely because they rely on oppressive atmosphere, ambiguous audio, and vulnerability rather than scripted pop-ups ([r/HorrorGaming 2024a](https://www.reddit.com/r/HorrorGaming/comments/1ehnj1u/what_are_some_really_scary_games_that_dont_use/), [r/HorrorGaming 2024b](https://www.reddit.com/r/HorrorGaming/comments/1dxllev/horror_games_without_cheap_jumpscares/)).
- **Subversion of the Mundane & Intimate Violation:** Viral horror media (*P.T.* analysis — 1.91M views, *Midnight Hoops* — 2.59M TikTok plays, *Greylock* Jungian analog horror — 2.7M plays, *SALVARE* — 720K plays, and *r/nosleep* domestic-observation horror) shows that starting inside an ordinary, recognizable routine (a night shift, a hallway, a familiar voice) and introducing one uncanny impossibility produces immediate dread within 30 seconds ([KazzaGamesTV](https://www.youtube.com/watch?v=XdLzn3njH-o), [TikTok/@petitjusgames](https://www.tiktok.com/@petitjusgames/video/7651389105477111058), [TikTok/@chaseghost77](https://www.tiktok.com/@chaseghost77/video/7671750103643852062)).
- **Vulnerability & False Safety:** In *Amnesia: The Dark Descent*, removing combat forces run/hide decisions while punishing prolonged hiding in darkness (sanity drain); Hard Mode strips danger music so players must decode raw environmental audio ([Frictional Games Post-Mortem](https://frictionalgames.com/2011-07-amnesia-post-mortem/)). Similarly, *Resident Evil 2 Remake* conditions players to crave safe-room audio relief—making any later violation of that safe zone hit like a betrayal ([Polylusion 2026](https://polylusion.com/blog/sound-design-horror-games)).

## 2. Two-Layer Stalker AI & Pacing Directors

- **Alien: Isolation Macro/Micro Split (GDC 2015 — Andy Bray & Clive Lindop):** The Macro AI (Director) knows the player's location and tracks a continuous **menace gauge** (proximity, line-of-sight, motion-tracker distance weighted by navmesh reachability). It issues *sector hints* to the Micro AI without handing over exact coordinates. The Micro AI hunts purely through physical sensors (vision cone, sound propagation). When menace peaks, the Director forces the Stalker backstage to bleed down tension—preventing desensitization ([Armoury 2026](https://medium.com/@armoury_ale_0s/how-to-build-a-stalker-system-for-your-game-77ad2babb127)).
- **Left 4 Dead Director Principle (Mike Booth):** Modulate threat *frequency and pacing* rather than inflating enemy HP or cheap lethality, preserving a rhythmic tension–release curve.

## 3. Psychoacoustics, Silence & Binaural HRTF

- **Short Auditory Pathway:** Unlike vision (which requires turning the camera), spatialized audio reaches the amygdala before conscious appraisal. Binaural HRTF (Web Audio `PannerNode` with `panningModel = 'HRTF'`) lets headphone players localize footsteps directly behind their left shoulder or on the floor above—turning hiding into active spatial listening ([Althera Games 2026](https://altheragames.com/en/blog/horror-game-sound-design), [Polylusion 2026](https://polylusion.com/blog/sound-design-horror-games)).
- **Silence as an Active Weapon:** Silence only terrifies when it interrupts an established sonic floor (-30 to -20 dB ambient room tone). Cutting ambience for 2–4 seconds—or applying a sudden low-pass muffle—signals presence before any visual cue. Keep a subtle room tone underneath so digital zero does not feel like an audio bug ([Meru 2026](https://www.merustack.com/en/blog/horror-game-sound), [Pixflow 2026](https://pixflow.net/blog/horror-sound-design/)).
- **Dynamic Range & Low-End Realism:** Heavy compression destroys horror; leaving wide dynamic headroom (quiet tension bed vs. controlled stinger peak, protected by a master brickwall limiter for player safety) makes small sounds feel huge. True infrasound (<20 Hz) lacks robust empirical proof and disappears on consumer speakers/headphones; **30–80 Hz sub-bass drones** paired with subtle mid-frequency harmonics translate reliably across both headphones and laptop speakers ([Pixflow 2026](https://pixflow.net/blog/horror-sound-design/)).
- **Twisted Human Voice:** Nonlinear vocal sounds (ragged breathing, whispered mimicry, tape-warped voices) trigger primal alarm responses faster than generic monster roars ([Pixflow 2026](https://pixflow.net/blog/horror-sound-design/)).

## 4. 2026 Web 3D Engine & Asset Pipeline Reality

- **WebGPU Is Cross-Browser in 2026:** Safari 26 (Sept 2025) shipped WebGPU across macOS/iOS, joining Chrome and Firefox ([Cinevva 2026](https://app.cinevva.com/guides/webgpu-vs-webgl-games)). Three.js `three/webgpu` (`WebGPURenderer`) automatically falls back to WebGL2 on older GPUs, with TSL (`three/tsl`) shaders compiling to both WGSL and GLSL ([Three.js Resources](https://threejsresources.com/webgpu/migration)).
- **Godot 4 Web Export Trade-Offs:** Godot 4's Compatibility renderer still targets WebGL2 only; Godot 4.7.2 single-threaded `index.wasm` is **39.5 MB unpacked** (exceeding Cloudflare Pages' 25 MiB limit); threaded exports require COOP/COEP `SharedArrayBuffer` headers; C# web export remains unsupported ([Ziva 2026](https://ziva.sh/blogs/godot-web-export), [Godot Docs](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)).
- **Antigravity CLI (`agy`) Standards:** Workspace root context uses `GEMINI.md`; active skills live in `.agents/skills/<name>/SKILL.md`; MCP config lives in `.agents/mcp_config.json` ([Antigravity Docs](https://antigravity.google/docs/cli/gcli-migration/)).
- **Verified CC0 Asset Sources:**
  - **BigSoundBank:** CC0 1.0 / WTFPL / Public Domain, commercial use allowed, no mandatory attribution ([BigSoundBank Licenses](https://bigsoundbank.com/licenses.html)).
  - **Poly Haven:** 100% CC0 PBR textures, HDRIs, and 3D models ([Poly Haven](https://polyhaven.com/)).
  - **Quaternius:** 100% CC0 low-poly 3D models ([Quaternius](https://quaternius.com/)).
  - **Earshot SFX (itch.io):** 653 MB pack + `License.txt` ([itch.io](https://nicholasjudy567.itch.io/the-designers-choice-earshot/purchase)) — exact license terms **unverified** until `License.txt` is inspected.
  - **Real SFX:** Identified as *"Real SFX: Motion Video Sound Design"* on AIStoreHub ([AIStoreHub](https://www.aistorehub.in/topics/sound-effects)) — license **unverified**; do not ship without verification.
