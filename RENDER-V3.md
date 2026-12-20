# Render V3.1 — deterministic renderer + cinematic lighting

V3 is additive: the V2 Three.js and Blender workflows remain available. Use V3 for new Three.js scenes.
This repository is public; submit only assets and scenes you are authorized to publish.
GitHub-hosted runs are bounded software/visual QA, not a continuous general-purpose render service.

## Muse workflow
- Put a scene at `scenes/<name>/index.html`. Use bundled/local assets, Three.js 0.187.0 and explicit deterministic timeline.
- Set `window.__ready=true` only when geometry/textures are ready; implement `window.setTime(seconds)` as an absolute-time render. It may return a promise. Do not base simulation on elapsed wall clock, random state, setInterval or sequential frame count. Seed randomness; bake physics or seek scene state deterministically. V3 freezes requestAnimationFrame loops and CSS animations after readiness, but cannot infer or freeze every application timer.
- V3 passes query parameters: w, h, render=1, aa=1/0, rs (internal supersampling), shadow=1/0, noshadow=0/1, profile. Scene must honor these settings and correctly size the 3D canvas and overlays. Page capture preserves DOM subtitles. Canvas capture intentionally omits DOM.
- Imports from the exact pinned jsDelivr/unpkg Three.js package are rewritten to local installed Three.js. Other external URLs are blocked. Use `/assets/` for shared assets or files under the scene folder. This is deterministic asset routing, not a complete security sandbox; only run trusted code on your own hardware.
- Legacy scenes use original mode and may still need fixes for absolute-time animation, random state, fonts, or asset paths. No automatic HTML-to-Blender conversion.

## Run
Open Actions → **Render V3.1 - QA & Cinematic** → Run workflow. Choose scene and profile; start with `render-v3-qa`, 1 second, 6 or 12 FPS, 360×640. Hosted preview is restricted to 0.5–3s, 72 frames, 720×1280 max, CPU, no supersampling. There is no auto-repeat loop.
Download the artifact and inspect report.json status `verified`, ffprobe.json, preview.mp4 and contact.jpg.

For local or trusted private workers (Node 22+, FFmpeg/ffprobe, Chromium):
```bash
npm ci --ignore-scripts
npx --no-install puppeteer browsers install
SCENE=render-v3-qa START=0 DURATION=1 FPS=24 RESOLUTION=1080x1920 PROFILE=workshop \
  CAPTURE_MODE=page SUPERSAMPLE=1 SHADOWS=true BACKEND=cpu OUT_DIR=render-job-v3 node scripts/render-v3.mjs
OUT_DIR=render-job-v3 CRF=18 node scripts/encode-v3.mjs
```
Optional CHROME_PATH=/absolute/path/to/chrome uses installed browser. BACKEND=gpu requires an actual hardware WebGL adapter; software/unknown renderer fails instead of silently pretending to be GPU. GPU compatibility is hardware/driver dependent.
Production jobs support resolutions up to 4K and 1–60 FPS, internal supersampling 1/1.5/2 with max 4096px internal surface. These are config limits, not guaranteed speed or tested 4K capacity. PNG frames can use significant space. Render per shot; check disk and time budget. MAX_SECONDS defaults to 3600 locally; explicit bounds 10–21600. FRAME_TIMEOUT_MS defaults to 90000 locally. CRF 12–28 for H.264.
Encoder produces video-only MP4; mix voice/music/SFX separately. No audio production in V3.1.

## Stability guarantees and limits
- Immutable manifest binds source SHA-256 (scene, shared assets, Three.js package, lockfile, V3 scripts), config, runtime version, backend and lighting. Reuse exactly the same output folder/settings to resume; changes require a new output directory.
- Frames use PNG CRC, full decompression, decoded size validation and hash metadata. Atomic file and checkpoint writes protect partial output. Resume re-renders missing or corrupted frames only. Exclusive lock prevents simultaneous writers. If a process is killed hard and leaves .render.lock, confirm no live owner before removing it; never blindly delete locks.
- A frame has max two attempts, with browser restart between attempts. Launch and page evaluation have bounded timeouts. Disk checked at intervals, no unlimited retries. A killed CI machine may lose ephemeral local frames; use durable storage on worker for full resume.
- Export rejects incomplete frame sets, encodes temp MP4, checks H.264 dimensions/FPS/count/duration and decodes the video before publishing. Stale output is moved aside after invalid checkpoints or encode failure. Report includes duplicate and sampled dark/flat frame candidates; these are advisory, not visual correctness proof. Check contact sheet.
- Source changes are checked again before marking the job rendered; transient source changes followed by reversion are not detectable. Keep assets immutable during a job; deterministic fixture checksum does not prove every scene deterministic across different browsers, devices or GPU drivers. Full 4K, GPU, long-episode and physical Android QA remain separate.

## Cinematic lighting — scene opt-in
Original keeps artist settings intact. Daylight is balanced neutral, Workshop warm key/cool fill and warm rim, Night blue key with warm rim. ACES Filmic exposure, sRGB, adjustable shadows, 1024 map on hosted previews and up to 2048 on local workers. Original scenes keep their own settings. No geometry/material/camera changes. Shadow result also depends on scene frustum, castShadow and receiveShadow.

To enable advanced profile on a scene:
```js
window.__renderScene = { THREE, renderer, scene, key, fill, rim, hemi };
window.__ready = true;
```
key must be a DirectionalLight; fill/rim any Light, hemi optional HemisphereLight. Key position and shadow camera remain artist-owned. Do not override managed color/intensity/exposure after profile application in setTime; handle scene-specific lighting intentionally. If rig is absent, V3 explicitly rejects non-original instead of claiming an upgrade. Existing HTML can retain original mode.
Supersampling works for pages whose scene respects rs/devicePixelRatio; page screenshot is downsampled with Lanczos to final dimensions. It cannot make poor geometry or texture quality more detailed. DOF, AO, motion blur and audio are not included.

## Tests and evidence
```bash
node --test tests/v3-core.test.mjs
QA_DIR=/tmp/v3-qa FULL_QA=1 node tests/qa-v3.mjs
```
FULL_QA runs locally only (includes supersampling), on a fresh QA_DIR. CI runs smaller integration test. Intentional failing scene is for diagnostics testing, not production.
Local build validated 9 unit tests and 11 real browser integration scenarios, including corrupted/missing frames, manifest mismatch, bounded actual page exception retry, deterministic fixture first-frame hash, verified profiles, supersampling, capture modes and encoder failure. See V3 workflow for independent CI evidence; do not assume CI passed before actual result.
