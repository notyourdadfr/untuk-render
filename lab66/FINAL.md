# Studio 6.6.1 · branch studio/v66-final-qc
Benchmark terisolasi untuk bench66. Panduan ini menggantikan perintah uji lokal README 6.6. Gunakan Node 24, Python 3.12, FFmpeg dan ffprobe. Dari root repo:

```bash
npm ci
python3 -m pip install playwright==1.62.0 Pillow==13.0.0
python3 -m playwright install chromium
export WIDTH=540 DOF=1 WORKERS=2
node scripts/pose66.mjs 360
python3 lab66/capture.py
python3 lab66/delivery.py
```
Jalankan tahap berikutnya hanya bila tahap sebelumnya sukses. Gunakan executable Chromium lokal yang sama untuk CHROME dan PUPPETEER_EXECUTABLE_PATH jika tersedia. Delivery memeriksa ID scene, 360 PNG beserta hash, cek pose dan seek, decode, resolusi, durasi dan frame macet sebelum membuat ZIP bisu. Jalankan ulang capture untuk melanjutkan cache dengan konfigurasi yang sama.

Actions memakai lab66/control.json, antrean dan persetujuan preview seperti README sebelumnya. Render Actions menggunakan mesin V4 dan checkpoint shard, berbeda dari renderer lokal. Ubah id request tiap uji baru. Dashboard memerlukan Issues aktif. Batas pengujian: area benturan diperkirakan dari proxy; keamanan subtitle berdasarkan metadata. Hasil tanpa audio tidak membuktikan mix. Periksa kontak jari dan ayunan kaki secara visual.
