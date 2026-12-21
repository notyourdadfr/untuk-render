# Muse production — V4.2
Use the existing repository notyourdadfr/untuk-render. The old manual production workflow is removed. Do not use the old dispatch form, render locally, or request an Actions write PAT.

1. Commit the finished public scene under scenes/<name>/index.html.
2. Push exactly one NEW JSON matching the README schema to render-requests/<unique-id>.json on main. Use original profile and scene camera if required by the approved visual look.
3. Record the commit SHA, locate the exact push-triggered Render V4.2 - Auto Queue run for it, then monitor. Let GitHub calibrate, choose chunks, render serially, retry within bounds, assemble and verify.
4. On success retrieve the verified production artifact using scripts/delivery_v42.py and existing GH_TOKEN with Actions read. For long jobs use bounded polling or resume polling; do not blindly resubmit.
5. Reuse the existing private delivery-out ledger, perform final audio mixing and visual QC in Muse, attach through its native supported attachment tool, then record actual receipt. Do not claim delivery before receipt. See DELIVERY-V4.2.md.

For the 85-second Flat Tracker episode, use README example with a unique request ID. All scene inputs and parameters are public; do not commit private assets or credentials. Hosted Actions limits and acceptable-use policy apply.
