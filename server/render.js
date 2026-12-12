// 出片：按平台生成 HyperFrames 工程，渲染成 mp4，再打包
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import subsetFont from "subset-font";
import { ROOT, config } from "./config.js";
import { PLATFORM } from "./platforms.js";
import { composition } from "./template.js";
import { duration, trimSilence, concatWav, poster, resizeImage, loudnorm } from "./media.js";
import * as fish from "./fish.js";

const run = promisify(execFile);
const HF = path.join(ROOT, "node_modules/.bin/hyperframes");
const GSAP = path.join(ROOT, "node_modules/gsap/dist/gsap.min.js");
const SFX = path.join(ROOT, "assets/sfx");
const FONT = path.join(ROOT, "assets/fonts/NotoSansSC.ttf");
const HF_JSON = JSON.stringify({ $schema: "https://hyperframes.heygen.com/schema/hyperframes.json", paths: { assets: "assets" } }, null, 2);
const VO_START = 0.4;

// 全站同一时间只渲染一个任务，避免把服务器 CPU 吃满
let queue = Promise.resolve();
export const enqueue = (fn) => (queue = queue.then(fn, fn));

const fileName = (p, voiced) => `${p.label}-${p.orient === "v" ? "竖版" : "横版"}-${voiced ? "有口播" : "无口播"}`;

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]);
  }));
}

/** 用分段语音算出时间点：tap 在那一段说完时，acts 按段内比例 */
function voiceCues(p, segs) {
  let t = 0, tap = null;
  const acts = [];
  segs.forEach((s, k) => {
    const v = p.voice[k];
    if (v.tap) tap = t + s - 0.15;
    (v.acts || []).forEach((f) => acts.push(t + s * f));
    t += s + (k < segs.length - 1 ? 0.15 : 0);
  });
  // 小手要提前 0.6 秒滑入，点击不能早于 1.1 秒；不够就让口播晚一点开始
  const start = Math.max(VO_START, 1.1 - tap);
  return { start, tap: start + tap, acts: acts.map((a) => start + a), voDur: t };
}

/**
 * settings: { platforms:[{id,name,desc,face}], spoken, voice:{key,sample,mime}|null }
 * onProgress(text)
 */
export async function renderJob(jobDir, settings, onProgress) {
  const work = path.join(jobDir, "work");
  const out = path.join(jobDir, "out");
  await fs.rm(work, { recursive: true, force: true });
  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(work, { recursive: true });
  await fs.mkdir(out, { recursive: true });

  const plats = settings.platforms.map((s) => ({ ...s, p: PLATFORM[s.id] })).filter((s) => s.p);
  const sfxDur = {};
  for (const f of ["whoosh.wav", "click.wav", "pop.wav"]) sfxDur[f] = await duration(path.join(SFX, f));

  // 共用素材：头像、字体子集
  const shared = path.join(work, "_shared");
  await fs.mkdir(shared);
  await resizeImage(path.join(jobDir, "faces/avatar.png"), 400, path.join(shared, "avatar.png"));
  const text = plats.map((s) => [s.name, s.desc, s.p.kicker, s.p.head, s.p.btn, s.p.done, ...s.p.actions.map((a) => a.text)].join("")).join("") +
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz？，。！+@._-·✓ ";
  await fs.writeFile(path.join(shared, "noto.ttf"), await subsetFont(await fs.readFile(FONT), text.replace(/<[^>]+>/g, ""), { targetFormat: "truetype" }));

  // 口播（可选）
  const voiced = {};
  if (settings.voice) {
    onProgress("正在克隆声音");
    const { key } = settings.voice;
    const voiceId = await fish.createVoice(key, settings.voice.sample, settings.voice.mime);
    try {
      for (const s of plats) {
        onProgress(`正在合成${s.p.label}的口播`);
        const dir = path.join(work, `vo-${s.id}`);
        await fs.mkdir(dir);
        const segs = [];
        for (const [k, v] of s.p.voice.entries()) {
          const raw = path.join(dir, `${k}-raw.wav`), wav = path.join(dir, `${k}.wav`);
          await fish.speak(key, voiceId, v.text.replaceAll("{n}", settings.spoken || s.name), raw);
          await trimSilence(raw, wav);
          segs.push(wav);
        }
        const vo = path.join(dir, "vo.wav");
        await concatWav(segs, 0.15, vo);
        const cues = voiceCues(s.p, await Promise.all(segs.map(duration)));
        voiced[s.id] = { file: vo, ...cues, voDur: await duration(vo) };
      }
    } finally {
      await fish.deleteVoice(key, voiceId);
      await fs.rm(settings.voice.sample, { force: true });
    }
  }

  // 每个平台出无口播版，有录音再出有口播版
  const tasks = [];
  for (const s of plats) {
    tasks.push({ s, voice: null });
    if (voiced[s.id]) tasks.push({ s, voice: voiced[s.id] });
  }
  let done = 0;
  onProgress(`正在渲染 0/${tasks.length}`);
  const outputs = [];
  await pool(tasks, config.renderConcurrency, async ({ s, voice }) => {
    const name = fileName(s.p, !!voice);
    const dir = path.join(work, `${s.id}-${voice ? "vo" : "novo"}`);
    const a = path.join(dir, "assets");
    await fs.mkdir(a, { recursive: true });
    await fs.copyFile(path.join(jobDir, `faces/${s.face}.png`), path.join(a, "you.png"));
    for (const f of ["avatar.png", "noto.ttf"]) await fs.copyFile(path.join(shared, f), path.join(a, f));
    for (const f of Object.keys(sfxDur)) await fs.copyFile(path.join(SFX, f), path.join(a, f));
    await fs.copyFile(GSAP, path.join(a, "gsap.min.js"));
    let o;
    if (voice) {
      await fs.copyFile(voice.file, path.join(a, "vo.wav"));
      o = { tap: voice.tap, acts: voice.acts, total: +(voice.start + voice.voDur + 1.2).toFixed(2), voice: { start: voice.start.toFixed(3), duration: voice.voDur } };
    } else {
      const last = Math.max(s.p.tap, ...s.p.actions.map((x) => x.t));
      o = { tap: s.p.tap, acts: s.p.actions.map((x) => x.t), total: +Math.max(5.5, last + 2.5).toFixed(2), voice: null };
    }
    await fs.writeFile(path.join(dir, "index.html"), composition(s.p, { ...o, name: s.name, desc: s.desc, sfxDur }));
    await fs.writeFile(path.join(dir, "hyperframes.json"), HF_JSON);
    const raw = path.join(dir, "render.mp4");
    await run(HF, ["render", "-o", raw, "--quiet"], { cwd: dir, timeout: 10 * 60_000, maxBuffer: 1 << 26 });
    const mp4 = path.join(out, `${name}.mp4`);
    if (voice) await loudnorm(raw, mp4);
    else await fs.rename(raw, mp4);
    const d = await duration(mp4);
    await poster(mp4, d * 0.6, path.join(out, `${name}.jpg`));
    outputs.push({ platform: s.id, label: s.p.label, orient: s.p.orient, voiced: !!voice, file: `${name}.mp4`, poster: `${name}.jpg`, duration: +d.toFixed(2) });
    onProgress(`正在渲染 ${++done}/${tasks.length}`);
  });

  // 打包：视频 + 表情
  onProgress("正在打包");
  const pack = path.join(work, "_pack");
  await fs.mkdir(path.join(pack, "视频"), { recursive: true });
  await fs.mkdir(path.join(pack, "表情"));
  for (const o of outputs) await fs.symlink(path.join(out, o.file), path.join(pack, "视频", o.file));
  for (const f of await fs.readdir(path.join(jobDir, "faces"))) await fs.symlink(path.join(jobDir, "faces", f), path.join(pack, "表情", f));
  await fs.rm(path.join(jobDir, "all.zip"), { force: true });
  await run("zip", ["-0", "-r", "-q", path.join(jobDir, "all.zip"), "."], { cwd: pack });
  await fs.rm(work, { recursive: true, force: true });

  const order = Object.keys(PLATFORM);
  outputs.sort((x, y) => order.indexOf(x.platform) - order.indexOf(y.platform) || Number(x.voiced) - Number(y.voiced));
  return outputs;
}
