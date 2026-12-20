# Render Studio V4 — 4.0.0-beta.1
Additive upgrade to V3.1. Node 22+, Three.js 0.187.0, Puppeteer 26.2.0 (lockfile), FFmpeg/FFprobe. No paid API; GPU is optional and must be a real verified hardware WebGL adapter. CPU uses SwiftShader.

## Muse / local setup
```sh
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install puppeteer browsers install chrome
# install ffmpeg with your OS package manager if missing
node scripts/studio-v4.mjs
```
Open http://127.0.0.1:8787 on the machine hosting Muse. Local-only, no public binding. Queue, estimate, cancel, resume, preview, download MP4 and QC. Do not expose it directly on the public internet. Use local CLI if Muse has no browser:
```sh
printf '{"scene":"golden-workshop","duration":10,"preset":"preview","strict":true}' > job.json
node scripts/job-v4.mjs job.json output-golden
```
Outputs final.mp4, contact.jpg, guardian.json, manifest.json, report.json, events.ndjson, PNGs and pose checkpoints. On failure read output-golden.state.json and logs. Re-run same command and same immutable inputs/runtime to resume; changing source or settings requires new output. A stale .render.lock is manually removable only after confirming its process is dead. Keep outputs out of git.

## Milestones
- V3.0/V3.1: retained V3 checkpoint, atomic file and full FFmpeg verification, ACES filmic lighting, PCF shadow.
- V3.1.1: Golden Scene 10/30/60-second local stress tests, CI smoke. 20-second benchmark loops by design.
- V3.1.2: scene opt-in PMREM procedural environment, SSAO and restrained bloom; no ray-tracing.
- V3.1.3: quality presets preview/balanced/ultra; raw RGBA storage estimate; measured budget-based preset selection via adaptive-v4.mjs (no silent downgrade).
- V3.2: absolute-time deterministic camera timeline, hero/macro/tracking/overview.
- V3.3: two-link IK, authored contact/limb/floor/clearance probes, per-frame checkpoints. Not a general-purpose physics engine or collision detector.
- V3.4: deterministic original procedural ambience/engine/metal/welding SFX; AAC mux. No voice actor, TTS or dialogue.
- V3.5: Guardian independently checks every PNG, pose checkpoint, AV stream, full decode and hash; dark/flat/repeat advisory only; manually review contact sheet.
- V4: loopback dashboard and CLI orchestrate stages. Legacy scene must expose ready + setTime; select camera scene, audio none, basic effects, original lighting, strict false unless it implements the relevant contracts. No arbitrary Blender/Godot import.
- Golden: original low-poly workshop, motorcycle, mechanic/tool, sparks, day/night, metal materials; intentionally a technical calibration scene, not a final art asset. 20s loop ensures reproducibility.

## Golden regression
Render a fixed job to a NEW directory before and after a change. Keep machine, scene timeline, chrome/driver, resolution, fps and effects the same. Run:
```sh
node scripts/benchmark-v4.mjs baseline-dir candidate-dir > compare.json
```
Comparison reports timing delta only if settings/runtime match; still requires same physical host/load. Changes to rendered frames are not automatically bad. Inspect contact sheets manually. Do not equate repeated hashes in this loop with dropped frames.

## GitHub Actions
Render V4 Studio - Golden QA runs short basic+advanced checks on relevant commits. Manual preview accepts a committed scene and 0.5–3 seconds, bounded resolution/fps/timeout; artifacts retained 5 days. GitHub hosted CI is not a continuous free render farm. Longer productions run on Muse/owned compute; do not assume unlimited quotas. No cron.

## Known limits
Prototype dashboard stores local jobs and serializes them; no multi-host orchestration, full renderer memory profiling, GPU benchmark, long narrative lip-sync or general mesh collision solver. Audio scenes max 360 seconds per shot; use shot segmentation. Input assets must be trusted local code. For production, test final 1080p/24–30fps timeline, verify motion visually and use separate output directories per segment.

### Adaptive calibration
`node scripts/calibrate-v4.mjs fresh-preview-dir another-fresh-preview-dir > measurements.json` extracts real render measurements (fresh frames only). Use these records in an input JSON with `job`, `measurements`, and `budget: {seconds, rawBytes}`, then `node scripts/adaptive-v4.mjs adaptive-input.json`. Unmeasured presets are never selected automatically. Calibrate on the same host/load and representative scene sections. The raw RGBA budget is an estimate, not exact compressed disk usage.
