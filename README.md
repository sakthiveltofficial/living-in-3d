<a href="https://living-in-3d.vercel.app/"><img src="docs/banner.jpg" alt="Living in 3D: a stone gate on a floating island above the clouds" width="100%"></a>

<h1 align="center">Living in 3D</h1>

<p align="center">
  <a href="https://living-in-3d.vercel.app/"><img src="https://img.shields.io/badge/Live%20preview-living--in--3d.vercel.app-c9974d?style=for-the-badge" alt="Live preview"></a>
</p>

<p align="center">
  An immersive WebGL scroll journey across five floating islands above a sea of clouds, introducing
  <b>Sakthivel Thangaraj, AI Systems &amp; Infrastructure Architect</b>.<br>
  <a href="https://living-in-3d.vercel.app/"><b>Enter the journey →</b></a> ·
  <a href="https://www.linkedin.com/in/sakthivel-thangaraj/">LinkedIn</a> ·
  <a href="https://github.com/sakthiveltofficial">GitHub</a>
</p>

<p align="center">
  <a href="docs/journey.mp4"><img src="docs/preview.webp" alt="Flying through the gate, over the clouds" width="100%"></a><br>
  <a href="docs/journey.mp4"><b>▶ Watch the full journey</b></a> (37 s, 1080p60 with sound, recorded frame by frame on an RTX GPU)
</p>

## The journey

| | | |
|:-:|:-:|:-:|
| <img src="docs/scene-gate.jpg" alt="Through the gate"> | <img src="docs/scene-stones.jpg" alt="The standing stones"> | <img src="docs/scene-courtyard.jpg" alt="The courtyard"> |
| **Through the gate** | **The standing stones** | **The courtyard** |
| <img src="docs/scene-orb.jpg" alt="Past the orb"> | <img src="docs/scene-colonnade.jpg" alt="Down the colonnade"> | <img src="docs/scene-summit.jpg" alt="The summit gate"> |
| **Past the orb** | **Down the colonnade** | **The summit gate** |

Scroll to fly. Move the mouse to push the grass and the stones. Turn the sound on for wind and chimes. After the summit, the journey loops back to the start through the mist.

## Run
```
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # static site in dist/ (deploy anywhere, e.g. Cloudflare Pages / Netlify)
```

Dev-only URL helpers:
- `?ch=2` jumps straight to a chapter (decimals allowed, e.g. `?ch=1.5` for mid-flight).
- `?q=low|medium|high` forces a quality tier.

## What's inside
| Feature | File |
|---|---|
| Scroll → camera flight: through the gate arch, a glide over the clouds, across the courtyard pond past the orb, down the colonnade, through the summit gate (Lenis, eased plateaus, soft snap, mouse/gyro look, banking) | `src/core/CameraRig.js`, `src/main.js` |
| Endless loop: the summit climb dissolves into drifting mist and returns to the first island | `src/main.js`, `src/core/Post.js` |
| Floating islands (procedural top + stalactite underside, PBR) | `src/world/Island.js` |
| Interactive stone arches and menhirs (cursor spring push + glow + chime) | `src/world/Architecture.js`, `src/world/Stones.js` |
| Instanced grass, wind gusts, cursor push and amber glow | `src/world/Grass.js` |
| Cloud sea (instanced billboards) + procedural cloud floor | `src/world/Clouds.js` |
| Ray-marched volumetric orb | `src/world/Orb.js` |
| Reflective pool, rising light veins, light beam, fireflies | `src/world/World.js`, `src/world/Particles.js` |
| Bloom, NaN guard, grain, vignette, lens rainbow, cursor glow | `src/core/Post.js` |
| Procedural audio (wind, chapter pads, stone chimes; no audio files) | `src/core/Audio.js` |
| Chapter UI, block-reveal veil | `src/ui/UI.js` |
| All tunables | `src/config.js` |

## Performance (no quality loss on capable GPUs)
- GPU tier detection picks a `high` / `medium` / `low` budget (`src/core/Quality.js`). It changes counts and resolutions, never which effects are shown.
- An adaptive FPS governor lowers the pixel ratio below 42 fps and restores it above 57 fps.
- Only islands within 2 chapters of the camera are drawn, and grass only within about 1 chapter. Patches have real bounds, so frustum culling works.
- Shadow maps are cached and re-rendered only when the sun moves to a new island or a stone moves.
- The pool reflection renders only near chapter 3. Rendering stops while the tab is hidden.
- Meshopt-compressed models: tree leaves thinned and simplified (about 1.5M → about 130k triangles), WebP textures (26 → 12.5 MB).
- All shaders are compiled before the Enter gate opens, so the first scroll never hitches.

Record the video: with `npm run dev` running and `npm i --no-save puppeteer-core`:
1. `node tools/record-video.mjs record raw.mp4` captures frames on a virtual clock, so every frame is exactly 1/60 s apart however slow the capture. `PACE=1.4` sets the scroll speed. Set `CHROME` if Chrome is installed elsewhere.
2. `node tools/render-audio.mjs raw.timeline.json raw.wav` renders the site's own procedural soundtrack offline, in sync with the camera.
3. `ffmpeg -i raw.mp4 -i raw.wav -c:v libx264 -b:v 7000k -af loudnorm=I=-18 -c:a aac -b:a 192k -movflags +faststart docs/journey.mp4` produces the final video.

Re-run the asset pipeline: `python tools/fetch_assets.py`, `node tools/optimize-tree.mjs tools/raw/island_tree_01/island_tree_01.gltf public/glb/island_tree_01.glb`, `node tools/webp-textures.mjs`.

## Credits
- HDRI, PBR textures and models: [Poly Haven](https://polyhaven.com) (CC0).
- Water normal map: three.js examples (MIT).
- Fonts: Cormorant Garamond and Inter (OFL), via @fontsource.
