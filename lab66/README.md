# Studio 6.6 • benchmark Flat Tracker
Branch studio/v66-production-lab, 15 detik, 24 fps. Status eksperimental. Tidak menyentuh main.
## Uji lokal
Jalankan dari root dengan Node 24, Python 3.12, FFmpeg dan ffprobe. Three.js 0.187.0, Puppeteer 26.2.0 sesuai package.json.
```sh
npm ci
python3 -m pip install playwright==1.62.0 Pillow==13.0.0
python3 -m playwright install chromium
node scripts/pose66.mjs 360
DOF=1 WORKERS=2 python3 lab66/capture.py
python3 lab66/delivery.py
```
Jika memakai Chromium sendiri, set CHROME dan PUPPETEER_EXECUTABLE_PATH ke executable yang sama. Probe wajib lulus sebelum capture. Untuk smoke test cache setelah capture DOF=1, gunakan python3 retry66.py pada Linux dengan binary chromium di root atau jalur absolut CHROME. Cache lokal di cache66/ memeriksa hash dan dimensi. Hapus cache bila ganti browser bawaan Playwright. DOF opsional di URL scene dengan dof=1.
## Hasil lokal
360 frame 360×640, dua worker, 138.28 detik capture sebelum encode. Salinan frame 176 dirusak, satu render ulang identik dan 359 cache hit. 7430 pemeriksaan. QC mengukur anchor, segmen, lantai, gerak root, rasio rotasi roda, visibilitas dan jarak hub terhadap proxy tong. Belum mengukur seluruh mesh, tabrakan jari, atau naturalitas. Waktu raih dan perpindahan dari posisi berdiri ke setang perlu review visual. Ekspresi berupa kedipan dan alis.
## Jalur Actions
Push perubahan lab66/control.json pada branch ini memicu preflight dan preview. Dashboard HTML membaca komentar Issue jika tersedia dan mengedit antrean lokal. Satu item ready per push, prioritas urgent lalu deadline. Commit file hasil edit untuk menerapkan. Cek artefak preview dan review.json. Untuk full tambahkan approved_run dan approved_digest lalu ganti mode ke full tanpa mengubah file lain. Preview dan full memakai renderer V4, AA/shadow, checkpoint per shard dan 4 shard 90 frame pada full contoh. DOF dan cache per PNG lintas eksekusi lokal tidak otomatis aktif di Actions. Untuk mix gunakan audio di assets/ sebelum preview, hapus silent dan isi audio dengan path input. Contoh bisu. GitHub hosted dan mix audio belum terverifikasi. Jangan memakai hasil lokal sebagai persetujuan preview Actions.
