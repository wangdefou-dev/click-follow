// ffmpeg / ffprobe 小工具
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);

export async function duration(file) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return Number(stdout.trim());
}
export const ffmpeg = (args) => run("ffmpeg", ["-loglevel", "error", "-y", ...args], { maxBuffer: 1 << 26 });

// 去掉首尾静音，转 48k 单声道 wav
export const trimSilence = (src, dst) => ffmpeg(["-i", src, "-af",
  "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
  "-ar", "48000", "-ac", "1", dst]);

// 几段语音按间隔拼成一条
export async function concatWav(files, gap, dst) {
  const inputs = files.flatMap((f) => ["-i", f]);
  const pads = files.map((_, i) => (i < files.length - 1 ? `[${i}]apad=pad_dur=${gap}[a${i}]` : `[${i}]anull[a${i}]`)).join(";");
  const cat = files.map((_, i) => `[a${i}]`).join("") + `concat=n=${files.length}:v=0:a=1[o]`;
  await ffmpeg([...inputs, "-filter_complex", `${pads};${cat}`, "-map", "[o]", "-ar", "48000", "-ac", "1", dst]);
}

// 截一帧当预览图
export const poster = (video, at, dst) => ffmpeg(["-ss", at.toFixed(2), "-i", video, "-frames:v", "1", "-vf", "scale='min(960,iw)':-2", "-q:v", "4", dst]);
// 图片缩放（头像用）
export const resizeImage = (src, size, dst) => ffmpeg(["-i", src, "-vf", `scale=${size}:${size}:force_original_aspect_ratio=increase,crop=${size}:${size}`, dst]);
// 响度统一到 -14 LUFS（有口播版）
export const loudnorm = (src, dst) => ffmpeg(["-i", src, "-c:v", "copy", "-af", "loudnorm=I=-14:TP=-1:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", dst]);
