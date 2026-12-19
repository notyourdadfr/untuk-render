# untuk-render

Repo khusus render animasi 3D vertikal (HTML + Three.js) memakai
**GitHub Actions**. Scene dirender frame demi frame di runner GitHub
(Chromium headless + SwiftShader), di-encode jadi MP4 pakai ffmpeg,
lalu di-upload sebagai artifact yang bisa di-download.

## Cara render

1. Buka tab **Actions** di repo ini.
2. Pilih workflow **Render** di sebelah kiri.
3. Klik **Run workflow**, isi:
   - `scene` — folder scene di `scenes/` (default `ucok-prototype-v3`)
   - `duration` — durasi detik (default `12`)
   - `fps` — frame per detik (default `24`)
   - `workers` — worker paralel (default `4`, sesuai 4 vCPU runner gratis)
4. Klik tombol hijau **Run workflow** dan tunggu sampai centang hijau.
5. Buka run yang selesai, scroll ke bagian **Artifacts** di bawah,
   download `render-<scene>-<nomor>`. Isinya MP4 hasil render +
   `contact.jpg` buat QC visual cepat.

Push ke branch `main` yang mengubah `scenes/**`, `scripts/**`,
`package.json`, atau workflow juga otomatis memicu render tes
(prototype 12 detik).

## Struktur

```
scenes/<nama-scene>/
  index.html   halaman scene (importmap three dari /node_modules)
  scene.js     scene Three.js; wajib window.setTime(t) + window.__ready
scripts/
  render.mjs   render frame JPG deterministik (720x1280, paralel)
  encode.sh    frame -> MP4 H.264 + contact sheet
.github/workflows/render.yml
package.json   three 0.187.0 + puppeteer 26.2.0
```

Scene baru: buat folder `scenes/<nama>/` dengan `index.html` +
`scene.js` yang mengekspos `window.setTime(t)` (deterministik, frame
bisa dirender urutan apa pun) dan `window.__ready = true`, lalu
trigger workflow dengan `scene = <nama>`.

Audio: kalau ada file audio, taruh di repo dan set env `AUDIO` di
step encode. Tanpa audio, MP4 diberi trek AAC senyap.

## Batasan yang perlu tahu

- **Menit Actions**: repo publik = gratis tanpa batas menit di runner
  standar. Repo privat = kuota menit gratis per bulan dari paket akun
  (2.000 menit/bulan di paket Free), sesudah itu berbayar per menit.
- **Batas satu job**: 6 jam. Workflow ini dipasang `timeout-minutes:
  120` biar render macet tidak makan kuota.
- **Artifact**: disimpan 14 hari (diatur `retention-days`), sesudah
  itu terhapus otomatis. Download MP4-nya sebelum kedaluwarsa.
  Kuota storage artifact repo privat terbatas; repo publik lebih longgar.
- **Kecepatan**: runner gratis 4 vCPU tanpa GPU, render WebGL pakai
  SwiftShader (CPU). Prototype 12 detik / 288 frame jadi patokan;
  episode 90 detik / 2.160 frame tinggal dikali proporsinya dari
  durasi run prototype.
- Frame mentah tidak di-upload sebagai artifact (berat); hanya MP4
  final + contact sheet.
