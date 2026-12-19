#!/usr/bin/env bash
# Encode frame JPG bernomor jadi MP4 vertikal + contact sheet QC.
# Env: FPS, DURATION, OUT (nama file MP4), AUDIO (opsional, file wav/mp3)
set -euo pipefail
FPS="${FPS:-24}"
DURATION="${DURATION:-12}"
OUT="${OUT:-render.mp4}"

if [ -n "${AUDIO:-}" ] && [ -f "$AUDIO" ]; then
  ffmpeg -y -v error -framerate "$FPS" -i frames/f%04d.jpg -i "$AUDIO" \
    -c:v libx264 -pix_fmt yuv420p -r "$FPS" -c:a aac -b:a 160k -ar 48000 -ac 2 \
    -t "$DURATION" -movflags +faststart "$OUT"
else
  # Tanpa file audio: trek AAC senyap biar MP4 kompatibel di semua player.
  ffmpeg -y -v error -framerate "$FPS" -i frames/f%04d.jpg \
    -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 \
    -c:v libx264 -pix_fmt yuv420p -r "$FPS" -c:a aac -b:a 64k -ar 48000 -ac 2 \
    -t "$DURATION" -movflags +faststart "$OUT"
fi

# Contact sheet 4x4 dari ekspor final buat QC visual cepat.
ffmpeg -y -v error -i "$OUT" -vf "fps=16/$DURATION,scale=270:480,tile=4x4" -frames:v 1 contact.jpg

ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,avg_frame_rate \
  -of default=noprint_wrappers=1 "$OUT"
ls -lh "$OUT" contact.jpg
