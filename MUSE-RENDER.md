# Muse render bridge — preview QA

Repository: `notyourdadfr/untuk-render` (public). This is a CI preview/test pipeline for the repository's animation software and scenes, not a general-purpose compute service. Do not upload client/private assets, credentials, or copyrighted assets you cannot publish.

## Blender preview

Pinned Blender 4.5.0 LTS, Cycles CPU, 16 samples, denoising, max 12 frames, max 540×960. It preserves scene aspect ratio; use a portrait camera/output in the source for 9:16. Compositing and sequencer are disabled for predictable QA. Audio is not included. Requires packed/baked assets and a camera. Avoid scene scripts; auto-execution is disabled. Real shots may still time out.

1. Save a public `.blend` under `scenes/` and commit it first. No Git LFS pointer-only files.
2. Actions → **Muse - Blender Preview QA** → Run workflow. For the first test select SMOKE, frame 1, 6 frames, 360×640.
3. Download the verified artifact from the run page. The MP4, first frame, manifest, and ffprobe report must all be present before claiming success.

## Trigger from Muse

Muse can use its existing GitHub authentication if available. Otherwise create a repository-scoped fine-grained personal access token for only this repo (Actions: read/write; Contents: read/write only if Muse needs to commit assets). Set a short expiration. Store it in Muse's secure environment as `GH_TOKEN`, never in prompts, commits, or logs. The examples require GitHub CLI installed and authenticated; the Actions UI is a no-CLI alternative.

```bash
# Trigger built-in smoke test; change job_id each run
gh workflow run blender-preview.yml -R notyourdadfr/untuk-render --ref main \
  -f job_id=muse-smoke-001 -f scene=SMOKE -f start=1 -f frames=6 -f quality=360x640

# Find the run with exact displayTitle "Blender preview muse-smoke-001"
gh run list -R notyourdadfr/untuk-render --workflow blender-preview.yml --limit 10 \
  --json databaseId,displayTitle,status,conclusion,url

# Once the correct numeric RUN_ID is returned:
gh run watch RUN_ID -R notyourdadfr/untuk-render --exit-status
gh run download RUN_ID -R notyourdadfr/untuk-render --dir muse-output
```

For a real shot replace `scene=SMOKE` with `scene=scenes/your-shot.blend` and choose its valid start frame. Check the manifest and report; do not report completion on dispatch alone. If a run fails, inspect its logs and any diagnostics; no automatic retry loops.

## Three.js

The existing `render.yml` workflow still works independently for short repository scene previews. See the root README for validated inputs and the deterministic scene interface. Use its own workflow and artifact, not the Blender workflow.

## Full video

For longer episodes use the existing worker scripts on an authorized local or self-hosted machine with appropriate capacity. See the root README. Standard hosted Actions are CPU-only here and subject to use limits; do not use them as a 24/7 render farm.

