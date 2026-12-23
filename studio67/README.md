# Muse · Universal Render Engine 6.7

Gunakan repo notyourdadfr/untuk-render branch main. Versi ini terpisah dari V4.2 dan V6.6.2. Jangan kirim job yang sama ke dua jalur.

## Dari HTML ke MP4

1. Commit HTML ke scenes/<scene>/index.html beserta aset lokalnya. Nama scene dan id hanya huruf, angka, garis bawah atau strip, awali dengan alfanumerik. Aset bersama di assets/. Jangan taruh token atau data privat di repo.
2. Push satu objek JSON ke studio67/request.json. Salin legacy.json untuk format V4.2 atau product.json untuk contoh deteksi durasi. Ubah id untuk request baru. Jalur render-requests/ tetap menjalankan V4.2. Workflow baru bernama Muse Universal 6.7. Dispatch manual memakai request terakhir.
3. Tanpa mode atau mode auto, preview teknis enam frame dilanjutkan render otomatis setelah lolos. Untuk review manusia gunakan mode preview. Unduh artifact inspection, lihat sheet.jpg dan review.json. Setelah setuju ubah mode ke full dan isi approved_digest dengan source dari review.json. Ini mencocokkan versi, bukan autentikasi reviewer. Perubahan sumber memerlukan preview baru.
4. Pantau log per shard. Maksimum 8 runner bersamaan, 24 potongan. Cache GitHub bersifat sementara. Re-run failed jobs untuk mencoba ulang. Download studio67-output.zip dari job deliver yang hijau. master.mp4 bisu; upload.mp4 memakai audio bila ada. Nilai caption dan pin opsional menjadi file teks. QC gagal memblokir ZIP. 
5. Hanya satu job per workspace lokal. Run terpisah di Actions memiliki workspace masing-masing. Anggaran V4.2 diterima sebagai metadata tervalidasi, timeout operasional mengikuti workflow. Mode kamera/FX/profile diteruskan sebagai parameter URL, penerapannya bergantung pada HTML. Tidak memakai pengarah kamera V4 secara otomatis.

## Kontrak HTML

Pilih satu dari dua API berikut. Semua waktu dalam detik absolut. Fungsi harus mengembalikan pose utuh untuk waktu berapa pun, dapat async. Matikan loop real-time jika query render=1.

- Lama: window.__ready=true dan window.setTime(t). Opsional window.__studioV4 dengan prepare(), duration, camera, probe(t).
- Baru: window.__studio67={ready:true,duration:4,camera,seek(t){...}}. Opsional prepare(), probe(t). Contoh lengkap di scenes/product67/index.html.

Kamera bisa dibaca dari __renderScene.camera. Klip yang dilaporkan hanya scene.animations yang diekspos. Durasi tak dikenal harus diberikan oleh JSON. Tidak menebak kontrol dari HTML statis. Gunakan ukuran viewport w/h, rs=1. Satu iframe tetap yang lebih besar diskalakan bila rasionya cocok. Gunakan /vendor/three/build/three.module.js dan /vendor/three/examples/jsm/ untuk Three.js 0.187.0. File eksternal tidak diunduh. Gunakan aset yang dimiliki. HTML tepercaya saja.

## Request dan QC

- Wajib id, scene. Default 720x1280, 24 fps. Pilihan 360x640, 540x960, 720x1280, 1080x1920 pada 6/12/24 fps. Durasi 0.5–120 detik, minimum 6 frame, maksimum 2880 frame, harus pas grid. keys opsional berupa enam indeks frame berbeda mulai dari 0; pertama untuk cover. Default merata, bukan deteksi makna visual.
- strict default false. Probe tersedia tetap diperiksa; strict true mensyaratkan probe. Tanpa rig, pose_checks=0 berarti tidak diterapkan. Tandai elemen teks di dokumen utama dengan data-subtitle untuk pemeriksaan batas aman. Tidak ada OCR. QC hitam/inset bersifat heuristik.
- audio opsional berupa path assets/nama.wav milik pengguna. Tanpa audio hasil bisu. File harus sesuai durasi. Pencampuran memakai satu input dan target -14 LUFS. 
- Modul /studio67/rig.mjs dapat dipakai untuk karakter dan kendaraan Three.js. Sesudah animasi dasar dan sebelum renderer.render, panggil bindings.apply(t). Ekspor probe ke adapter. Gunakan joint anak pada rig yang dikendalikan, bukan mesh tangki. Untuk anggota badan gunakan solver IK milik karakter lewat opsi solve(targetWorld,t,joint); tanpa solver, objek ditempatkan langsung. Tidak ada auto-rig mesh.

```js
import {rig} from '/studio67/rig.mjs';
const bindings=rig(THREE);
bindings.bind('seat', riderRoot, seatSocket, {offset:[0,0.12,0],orient:true,active:t=>t>=2});
bindings.clearance('shoe-wheel', shoe, wheelHub, 0.32);
window.__studio67={ready:true,camera,duration:5,
  seek(t){animateBase(t);bindings.apply(t);renderer.render(scene,camera)},
  probe(t){return bindings.probe(t)}
};
```

## Lokal

Node 24, Python 3.12, FFmpeg dan ffprobe. Dari root:

```bash
npm ci --ignore-scripts
python3 -m pip install playwright==1.52.0 Pillow==11.2.1
python3 -m playwright install --with-deps chromium
REQUEST=studio67/product.json python3 scripts/studio67.py local
```

CHROME dapat menunjuk binary Chromium lokal. Cache frame terverifikasi di cache67/. Salin output sebelum menjalankan job lokal berikutnya. Lihat job67.json, preview/, delivery67/qc.json, studio67-output.zip.