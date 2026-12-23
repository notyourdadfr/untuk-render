# Muse • Render Studio V6.6.2

Jalur produksi umum tetap mengikuti [MUSE-RENDER.md](../MUSE-RENDER.md) dan render-requests/. Gunakan jalur tambahan ini khusus untuk bench66, Flat Tracker 15 detik 24 fps. Rig mengacu ke permukaan jok. Probe memeriksa kontak 172 frame duduk, gerak, dan konsistensi seek. Laporan seat-report.json berasal dari uji lokal.

## Jalankan dari main

1. Salin example.json ke lab66/control.json, ganti id dan deadline berzona waktu, pilih mode preview, lalu push. Contoh tanpa audio. Untuk mix yang sudah dimiliki, commit aset di assets/ sebelum preview, ganti silent dengan audio berisi path sumber. Jangan taruh rahasia dalam repo.
2. Pantau Studio V6.6.2 di Actions. Lihat pose-report dan enam PNG preview. Buka dashboard.html secara lokal dengan nomor Issue progres jika Issues aktif. Bila tidak tersedia, lihat log Actions.
3. Sesudah review visual disetujui, ubah hanya control.json ke mode full, tambahkan approved_run (nomor run preview) dan approved_digest dari review.json. Jika isi repo selain control.json berubah, ulangi preview. Empat shard contoh masing-masing 90 frame. Cek qc.json sebelum menggunakan upload.mp4.
4. Untuk retry gunakan Re-run failed jobs. Satu item ready per push dipilih menurut urgent dan deadline. Tandai item lama done. Perubahan antrean lokal perlu di-commit.

## Uji lokal terpisah

Node 24, Python 3.12, FFmpeg dan ffprobe. Dari root jalankan:

```bash
set -e
npm ci
python3 -m pip install playwright==1.62.0 Pillow==13.0.0
python3 -m playwright install chromium
export WIDTH=540 DOF=1 WORKERS=2
node scripts/pose66.mjs 360
python3 lab66/capture.py
python3 lab66/delivery.py
```

Cache lokal dan DOF opsional berlaku di capture.py. Actions memakai renderer V4 dan checkpoint per shard. QC memakai titik kontak dan proxy terbatas, bukan collision seluruh mesh. Periksa tangan, jok dan kaki secara visual.