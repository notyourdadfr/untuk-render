# Untuk Render — V3.1

**[Render V3.1 — deterministik, resume, cinematic lighting](RENDER-V3.md)** adalah jalur baru; V2 dan Blender tetap dipertahankan. Untuk preview CI dan worker lokal, ikuti panduan V3.1.

---

# Untuk Render — V2 Recovery

## Status dan tujuan

Repo ini adalah pipeline produksi software animasi Three.js dan QA visual. GitHub-hosted Actions hanya untuk **preview/test singkat** scene yang ada pada repo. Untuk render panjang (termasuk Chopper/Wira), gunakan komputer/worker yang memang punya kapasitas render. GitHub standard runners bukan GPU farm tanpa batas. Jangan gunakan loop workflow otomatis, jangan menggandakan akun atau runner untuk mengakali limit.

## A. Preview melalui GitHub Actions

1. Buka Actions → Render V2 - Preview QA → Run workflow.
2. Pilih scene (mis. ucok-prototype-v3), start (detik), durasi 0.5–3 detik, FPS 6/12/24, resolusi 360×640 sampai 720×1280, dan shadows.
3. Mulai dari 1 detik, 6 FPS, 360×640, shadows OFF; ini tes, bukan kualitas final.
4. Buka run → Artifacts → preview-N. Isi: MP4, contact sheet, manifest, report.
5. Jika gagal, lihat log terakhir (fase render / readback, nomor frame), dan unduh diagnostics jika tersedia. Tidak ada auto-retry workflow atau penundaan tanpa batas.

Renderer V2 memakai satu Chromium/Puppeteer, dua percobaan per frame, timeout protokol 30 detik, operasi capture dibatasi, dan verifikasi frame/codec/dimensi sebelum ekspor. Capture default langsung dari canvas (DOM overlay tidak tercakup). GitHub preview memakai job maksimum 15 menit. PR yang mengubah pipeline atau scene memicu smoke test. Output preview disimpan 7 hari, diagnosis 3 hari. Repo publik: kode scene dan artifact bisa terlihat publik; jangan upload aset rahasia atau materi tanpa izin.

## B. Render penuh Three.js di worker sendiri

Prasyarat: Git, Node.js 22, FFmpeg, Chromium Puppeteer (diinstal npm), Linux/macOS atau WSL. Jalankan dari root repo:

```bash
npm install
SCENE=ucok-prototype-v3 START=0 DURATION=12 FPS=24 RESOLUTION=720x1280 SHADOWS=true OUT_DIR=render-ucok node scripts/render-v2.mjs
OUT_DIR=render-ucok bash scripts/encode-v2.sh
```

Output: render-ucok/preview.mp4, contact.jpg, report.json. Ganti OUT_DIR untuk render/versi lain. Jika terputus, ulangi command persis sama untuk melewati frame JPEG yang sudah tersimpan. Commit semua scene/aset yang diperlukan sebelum render; manifest memeriksa isi file yang dilacak Git. Jangan mengubah dependensi atau aset eksternal saat resume. Scene wajib punya window.setTime(t) deterministik (detik absolut) dan window.__ready=true setelah aset siap. Default canvas capture tidak mencakup overlay DOM: gunakan CAPTURE_MODE=page pada worker lokal bila overlay diperlukan (berisiko lebih lambat); pastikan scene responsif mengikuti w/h query dan screenshot viewport. Scene lama belum tentu responsif.

MP4 default memiliki audio senyap; tambah VO/SFX pada tahap editing. Tidak ada kualitas otomatis: tinjau contact sheet dan video. Runner V2 menggunakan versi dependensi yang sudah ada pada package.json: Three.js 0.187.0, Puppeteer 26.2.0. Gunakan perangkat GPU dengan browser driver yang sesuai bila membutuhkan kecepatan lebih; renderer V2 saat ini memakai SwiftShader CPU.

## C. Blender pada worker sendiri

Butuh Blender (disarankan 4.5 LTS) dan FFmpeg yang terpasang. Simpan proyek .blend dari Muse, pack resources, bake simulasi, dan pilih kamera aktif. Jangan upload aset privat ke repo publik ini. Contoh:

```bash
blender -b /path/shot.blend --python-exit-code 1 --python scripts/blender-worker.py -- --out shot01 --start 1 --end 48 --scale 50 --device CPU
ffmpeg -framerate 24 -i shot01/f%06d.png -c:v libx264 -pix_fmt yuv420p -movflags +faststart shot01.mp4
```

Ganti angka 24 dengan FPS yang tercatat pada shot01/manifest.json. Ulangi command Blender yang sama untuk resume. Gunakan --scale 100 untuk produksi final. --device SCENE mempertahankan device dari proyek Blender; GPU hanya jika mesin punya GPU dan Blender sudah dikonfigurasi. Script menggunakan engine dari scene (.blend), bukan mengonversi HTML otomatis. Hanya file .blend yang sama dan aset packed/baked yang aman untuk resume. Untuk frame berat, stop manual jika diperlukan. Tidak ada self-hosted Actions runner yang didaftarkan pada repo publik ini; jika ingin remote dispatch worker, gunakan repo privat terpisah dan mesin terpercaya.

## Muse handoff

Muse hanya perlu menyerahkan scene yang dapat dirender, nama shot, durasi/FPS, frame range, kamera aktif, asset packed, serta hasil smoke test. Jangan biarkan Muse mengklaim MP4 final tanpa frame count yang benar dan contact sheet. Gunakan satu folder per shot; render dan QC shot satu per satu sebelum assemble episode. Simpan sumber dan file final secara terpisah. Untuk produksi 10–15 menit, render per shot bukan seluruh episode dalam satu job.

## Referensi limit

- https://docs.github.com/en/actions/reference/runners/github-hosted-runners
- https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features
