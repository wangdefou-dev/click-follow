#!/bin/sh
# 用 ffmpeg 合成片尾用的三个音效（自制，随仓库以 MIT 发布）：点击、弹出、嗖
set -e
cd "$(dirname "$0")/../assets/sfx"
ffmpeg -loglevel error -y -f lavfi -i "sine=f=2400:d=0.06" -f lavfi -i "anoisesrc=d=0.06:c=white:a=0.6" \
  -filter_complex "[0][1]amix=inputs=2:weights=1 0.5,afade=t=out:st=0.004:d=0.05,volume=1.6,aformat=sample_rates=48000:channel_layouts=stereo" click.wav
ffmpeg -loglevel error -y -f lavfi -i "aevalsrc='0.9*sin(2*PI*(380*t+2600*t*t))*exp(-22*t)':d=0.16:s=48000" \
  -af "aformat=sample_rates=48000:channel_layouts=stereo" pop.wav
ffmpeg -loglevel error -y -f lavfi -i "anoisesrc=d=0.5:c=pink:a=0.8" \
  -af "bandpass=f=1800:width_type=o:w=1.4,afade=t=in:d=0.22,afade=t=out:st=0.24:d=0.26,volume=1.8,aformat=sample_rates=48000:channel_layouts=stereo" whoosh.wav
ls -la
