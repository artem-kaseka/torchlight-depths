<img src="assets/icon.svg" width="64" height="64" alt="">

# TORCHLIGHT DEPTHS

A dark-fantasy 3D isometric dungeon crawler built in Three.js and delivered as a single offline self-contained HTML file ([torchlight-depths.html](torchlight-depths.html)).

Explore procedural stone crypts room by room with a burning torch and steel broadsword — fighting skeletons, sewer rats, mossy slimes, and Dread-Lord Crypt Warden bosses, looting chests, unlocking sealed stairwells, and descending deeper into the depths.

![Runic Combat & Minimap](assets/preview-shrine.png)
![Depth 2 — The Sunken Crypt](assets/preview-depth2.png)
![Depth 3 — Crypt Warden Boss Fight](assets/preview-boss.png)

## Controls

- **Move:** `WASD` or `Arrow Keys` (or **Gamepad** Left Stick / D-Pad)
- **Attack (3-Hit Sword Combo):** `Space`, `J`, `Enter`, or **Left Click** (aims toward cursor) / Gamepad `A` / `X` / `RT`
- **Drink Health Potion:** `E`, `Q`, `H`, or **Right Click** / Gamepad `B` / `Y`
- **Toggle Sound:** `M` or bottom-right sound button
- **Restart after Death:** `R`, `Enter`, or click **Descend Again**

## Demo Video

- **1080p 60 fps stereo showcase (`35s`):** [torchlight-depths-demo.mp4](torchlight-depths-demo.mp4)

## Highlights

- **AAA Torchlight & Miniature Diorama Rendering**: Flickering `2048×2048` shadow-casting player torch, themed procedural `PMREMGenerator` PBR environment reflections, 12-sample rotated depth SSAO contact shadows, HD-2D tangent-space normal & roughness maps across 4 non-repeating flagstone variants, cut-away carved-slate walls, volumetric moonlight god-rays, arcane rune rings, animated firelight-reflecting wet puddles, selective warm bloom, highlight-weighted depth-aware tilt-shift bokeh, subtle 4×4 Bayer dithering, and drifting low-lying dungeon mist.
- **Tactile Combat, Bosses & Handcrafted UI**: Dynamic 3-segment flowing hero cloak, 3-hit sword combo animations, micro-hitstop, expanding shockwave rings, lingering molten-to-charred arena scorch decals, 3D-projected floating damage numbers, forged-iron & burnished-brass HUD frames, `N/E/S/W` fog-of-war minimap, Soulsborne winged-skull boss bar, and procedural Web Audio with vaulted-stone dungeon reverb.

## Play & Build

- **Play offline**: Open [torchlight-depths.html](torchlight-depths.html) (or [index.html](index.html)) directly in any WebGL-capable browser.
- **Rebuild single-file HTML from `src/`**:
  ```bash
  node build.mjs
  ```
- **Run automated Playwright QA**:
  ```bash
  node tools/verify.mjs
  ```
- **Record deterministic 1080p 60 fps demo video with stereo audio**:
  ```bash
  node tools/record_demo.mjs
  ```
