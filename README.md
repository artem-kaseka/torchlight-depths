<img src="assets/icon.svg" width="64" height="64" alt="">

# TORCHLIGHT DEPTHS

A self-playing 3D isometric dungeon explorer built in Three.js and delivered as a single offline self-contained HTML file ([torchlight-depths.html](torchlight-depths.html)).

A lone hooded adventurer carrying a burning torch and broadsword explores a gritty stone dungeon room by room — fighting skeletons, giant rats, mossy slimes, and towering Crypt Warden bosses, looting chests, unlocking sealed stairwells, and descending endlessly deeper. Plays itself immediately on load with zero input, or take over seamlessly at any time with **WASD / Arrow Keys + Space** (or a **Gamepad**).

![Key Shrine & Minimap](assets/preview-shrine.png)
![Depth 2 — The Sunken Crypt](assets/preview-depth2.png)
![Depth 3 — Crypt Warden Boss Fight](assets/preview-boss.png)

## Demo Video

- **1080p 60 fps stereo showcase (`35s`):** [torchlight-depths-demo.mp4](torchlight-depths-demo.mp4)

## Highlights

- **Torchlight & Miniature Diorama Rendering**: Flickering shadow-casting player torch (`PCFSoftShadowMap`), pooled warm wall torches & braziers, cold blue magic rune rings & volumetric moonlight god-rays, animated firelight-reflecting wet puddles, half-resolution selective warm bloom, highlight-weighted depth-aware tilt-shift bokeh, subtle 32-level 4×4 Bayer dithering, vignette, and film grain.
- **Procedural Dungeon & Cut-Away Architecture**: Multi-room stone dungeons with cut-away front walls, pillars, iron-barred cells, wooden & locked exit doors, descending stone stairs, chests, barrels, crates, hanging chains, archways, floor candles, banners, cobwebs, spike plates, swinging pendulum blades, and cycling depth themes.
- **Expressive Combat & Self-Playing AI**: Dynamic 3-segment flowing hero cloak, 3-hit sword combo animations, micro-hitstop, lingering bone/ooze aftermath, monster telegraphs, Crypt Warden ground-slam & furnace cleave, no-corner-cutting A* pathfinding, solid collision, and seamless manual/auto handoff.
- **Handcrafted Pixel HUD & Procedural Web Audio**: Hammered-iron & brass HUD frames, reactive hearts, top-right fog-of-war minimap, Soulsborne trailing boss bar, fading event toasts, plus synthesized Web Audio (vaulted-stone reverb, crackling torch fire, dungeon drone, water drips, combat & loot SFX) behind an unobtrusive corner toggle.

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
