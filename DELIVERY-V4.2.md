# Artifact Delivery V4.2 — Muse operator bridge
This delivery module is part of the V4.2 production pipeline. No browser, renderer, FFmpeg or third-party Python dependency on Muse. Python 3.11+ on Linux, standard library only. Before using any downloaded code, follow Muse's security review; if blocked, use its approved GitHub artifact API/connector instead. No paid API. No automatic external posting or public hosting.

## 1. Exact run ID and approved authentication
Push one new validated episode JSON under render-requests/ on main via Muse's existing GitHub connector. Record the resulting commit SHA; find the exact push-triggered Render V4.2 - Auto Queue run for that SHA and record its run ID. Do not guess the latest run. The delivery CLI uses an existing `GH_TOKEN` or `GITHUB_TOKEN` secret with repository Actions read permission. No external Actions write permission is required. Configure access via Muse's secure credential settings, never paste credentials in conversation. Do not circumvent its risk checks.

## 2. Wait, verify, prepare attachment
```sh
python3 scripts/delivery_v42.py --root delivery-out wait --repo notyourdadfr/untuk-render --run-id RUN_ID --destination STABLE_CHAT_ID
```
The CLI polls a bounded interval until the exact run succeeds, prefers render-production-RUN_ID, falls back to render-v4-RUN_ID for Golden QA, rejects expired or ambiguous artifacts, checks the GitHub ZIP digest if supplied, only reads approved file members, and verifies the MP4 SHA-256, byte size and matching passed Guardian/manifest. It does not encode or modify the movie. Limits: archive 200 MiB, individual MP4 150 MiB, wait max 10800 s, no extraction of arbitrary archive paths. Uses read-only API. Keep delivery-out persistent and private; do not commit it. Output JSON supplies each delivery ID, verified file path, resolution, status and checksum.

## 3. Muse attachment handoff (platform-specific)
For each item with status ready, immediately before attaching to the intended user chat:
```sh
python3 scripts/delivery_v42.py --root delivery-out claim --id DELIVERY_ID
```
The returned path is the MP4 to attach. Invoke ONLY Muse's supported native attachment tool for that conversation. The module deliberately does not invent a Muse attachment API or expose files publicly. After the actual attachment tool confirms success, record its real receipt/message ID:
```sh
python3 scripts/delivery_v42.py --root delivery-out ack --id DELIVERY_ID --receipt CONFIRMED_RECEIPT
```
If there is no native attachment tool, stop before claim and report the file path plus the GitHub run link, or arrange an approved delivery integration. If the tool outcome is unknown leave status sending; reconcile actual conversation first. Only after positively confirming the message was NOT sent, use:
```sh
python3 scripts/delivery_v42.py --root delivery-out release --id DELIVERY_ID --confirmed-not-sent
```
Then claim again. Never automatically retry an uncertain send. Repeated wait for the same repo/run/destination/member/hash produces the same ID and persistent status. A subsequent claim on sending/delivered fails. Separate intentional runs/destinations are separate deliveries. Same run with replaced bytes is a new item. Acknowledgement only records a receipt supplied by the actual sender; it does not itself send a file. Exactly-once messaging across crashes cannot be guaranteed without a native attachment API supporting idempotency. Persistent ledger blocks blind resend, not separate clients with unrelated ledgers.

## 4. Check progress
```sh
python3 scripts/delivery_v42.py --root delivery-out status
```
Run unit tests: `python3 -m unittest discover -s tests -p test_delivery_v42.py -v`. The current workflow verifies and uploads its own MP4; the authorized Muse client downloads it after run success. Artifacts expire; use a new successful run if needed. The integration does not pretend to send an attachment in Muse.

## Muse instruction
After pushing a new request, invoke the approved delivery CLI with the exact ID, stable chat identifier and persistent private output directory. When status ready, use the claim path with native attachment. ACK only when the platform reports receipt. Never render locally, never expose token, never call an imaginary attachment endpoint, and never resend sending or delivered items without reconciling.

## Migration
Keep the previous private delivery-out directory and stable destination; the ledger schema, delivery IDs and verified artifact format are unchanged. Do not start a fresh ledger or resend previously delivered runs. Existing unexpired legacy artifacts remain readable.
