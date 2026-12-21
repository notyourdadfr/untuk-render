# Render Studio V4.2 — Auto Queue

Production repository: `notyourdadfr/untuk-render`. V4.2 replaces all legacy Actions workflows; the validated V4 renderer and existing scene files remain unchanged. Delivery is now `scripts/delivery_v42.py`. Existing run history and artifact retention are unaffected.

## Muse: submit one episode without manual dispatch

Push one **new** JSON file per commit to `render-requests/<id>.json` on main. ID must match filename, globally unique. Scene must already be committed; no secrets/private data in this public repository. Example (Flat Tracker, 85 seconds):

```json
{"id":"flat-tracker-ep01-v42-001","scene":"flat-tracker","duration":85,"fps":24,"resolution":"1080x1920","fx":"basic","profile":"original","camera":"scene","strict":true,"calibration_start":62,"calibration_duration":5,"max_chunk_seconds":10,"budget_seconds":9000,"max_retries":1}
```

Workflow validates request, creates immutable claim tag (GitHub-provided job token only), calibrates, chooses largest safe chunk, renders serially, retries a failed chunk once within budget, concatenates and validates H.264, exact frame count, size, FPS, and SHA-256. Retains calibration/evidence artifact. No external Actions write PAT. No local rendering. The request represents a whole episode; no repeated manual dispatch. A failed/aborted claimed request requires a new ID for intentional restart; do not delete claim tags. Concurrent submissions queue; submit one request at a time for reliable scheduling. Manual fallback only accepts existing IDs.

Budget caps 120 seconds / 2880 frames / 24 chunks / 9000 wall seconds after request validation, with resolution-specific chunk limits. Calibration may reject expensive episodes. GitHub runner/platform limits and acceptable use apply; no promise of unlimited free compute. Final video silent: Muse performs final audio mix and visual QC.

## Delivery

Use V4.2 read-only delivery with explicit `--repo notyourdadfr/untuk-render`, run ID, and destination. Artifact name `render-production-<run_id>`, final.mp4 + guardian.json + manifest.json. Existing Actions read-only access to this same repository is sufficient. Reuse the same persistent private delivery ledger and destination ID to avoid duplicate attachments across the migration. Native Muse attachment and ACK remain Muse responsibilities. Never paste a PAT in chat. No Actions write token for Muse.

## Tests

`python3 -m unittest discover -s tests -p 'test_*.py'` and `node --test tests/v3-core.test.mjs tests/v4.test.mjs` (Node 22+, Three.js 0.187.0, Puppeteer 26.2.0).

Detailed Muse instructions: [MUSE-RENDER.md](MUSE-RENDER.md), [DELIVERY-V4.2.md](DELIVERY-V4.2.md). V3/V4 technical documents describe historical engine internals, not current workflow entrypoints.
