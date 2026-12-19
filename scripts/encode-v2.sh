#!/usr/bin/env bash
set -euo pipefail
DIR="${OUT_DIR:-frames-v2}"
# Refuse incomplete frame sets; FFmpeg must never silently export a truncated video.
read -r FPS COUNT WIDTH HEIGHT START < <(node - "$DIR" <<'NODE'
const fs=require('fs'),path=require('path');
const dir=process.argv[2],m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));
for(let i=0;i<m.count;i++){
 const p=path.join(dir,'f'+String(i).padStart(6,'0')+'.jpg');
 const b=fs.readFileSync(p);
 if(b.length<100||b[0]!==255||b[1]!==216||b.at(-2)!==255||b.at(-1)!==217) throw Error('Invalid frame '+i);
}
console.log(m.fps,m.count,m.width,m.height,m.start);
NODE
)
DURATION=$(node -p "$COUNT/$FPS")
OUT="$DIR/preview.mp4"
ffmpeg -hide_banner -loglevel error -y -framerate "$FPS" -start_number 0 \
  -i "$DIR/f%06d.jpg" -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -map 0:v:0 -map 1:a:0 -c:v libx264 -preset fast -crf 19 -pix_fmt yuv420p \
  -c:a aac -b:a 64k -t "$DURATION" -movflags +faststart "$OUT"
# Verify actual decoded frame count and dimensions.
ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=width,height,nb_read_frames,codec_name \
 -of json "$OUT" > "$DIR/ffprobe.json"
node - "$DIR" "$COUNT" "$WIDTH" "$HEIGHT" <<'NODE'
const fs=require('fs'),path=require('path');
const [dir,count,width,height]=process.argv.slice(2),s=JSON.parse(fs.readFileSync(path.join(dir,'ffprobe.json'))).streams[0];
if(Number(s.nb_read_frames)!==Number(count)||s.width!==Number(width)||s.height!==Number(height)||s.codec_name!=='h264') throw Error('MP4 verification failed: '+JSON.stringify(s));
const p=path.join(dir,'report.json'),r=JSON.parse(fs.readFileSync(p));r.status='verified';r.video=s;fs.writeFileSync(p,JSON.stringify(r,null,2));
NODE
STRIDE=$(( (COUNT+15)/16 ))
SAMPLES=$(( (COUNT+STRIDE-1)/STRIDE ))
ffmpeg -hide_banner -loglevel error -y -i "$OUT" \
 -vf "select='not(mod(n,$STRIDE))',scale=180:-2,tile=4x4:nb_frames=$SAMPLES" \
 -frames:v 1 -update 1 "$DIR/contact.jpg"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
 printf '### Render preview verified\n- Frames: %s\n- Resolution: %sx%s\n- FPS: %s\n- Duration: %ss\n' "$COUNT" "$WIDTH" "$HEIGHT" "$FPS" "$DURATION" >> "$GITHUB_STEP_SUMMARY"
fi
