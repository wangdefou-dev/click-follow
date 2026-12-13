// 人像抠图：MODNet（Apache-2.0，约 25MB）跑在 onnxruntime-node 上，CPU 一张约 1 秒。
// 表情图是深色纯色底，抠完再按底色把半透明边缘的颜色还原，放到亮色背景上不会有黑边。
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT } from "./config.js";

export const MODEL = process.env.MATTE_MODEL || path.join(ROOT, "models/modnet.onnx");
const S = 512; // 模型输入边长（32 的倍数）

let session;
async function model() {
  if (!session) {
    if (!fs.existsSync(MODEL)) throw new Error("缺少抠图模型，先运行 npm run setup");
    const ort = await import("onnxruntime-node");
    session = { ort, s: await ort.InferenceSession.create(MODEL, { intraOpNumThreads: 2 }) };
  }
  return session;
}

function ff(args, input) {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", ["-v", "error", ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const out = [], err = [];
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => err.push(d));
    p.on("error", reject);
    p.on("close", (code) => (code ? reject(new Error("ffmpeg: " + Buffer.concat(err).toString().slice(0, 300))) : resolve(Buffer.concat(out))));
    p.stdin.end(input || undefined);
  });
}
const raw = (file, w, h) => ff(["-i", file, "-vf", `scale=${w}:${h}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
async function size(file) {
  const out = await new Promise((resolve, reject) => {
    const p = spawn("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]);
    let s = ""; p.stdout.on("data", (d) => (s += d)); p.on("error", reject); p.on("close", () => resolve(s));
  });
  const [w, h] = out.trim().split(",").map(Number);
  if (!w || !h) throw new Error("读不出图片尺寸");
  return [w, h];
}

/** 抠出人像，写成带透明通道的 PNG */
export async function cutout(src, dst) {
  const [W, H] = await size(src);
  const [small, full, m] = await Promise.all([raw(src, S, S), raw(src, W, H), model()]);
  const x = new Float32Array(3 * S * S);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) x[c * S * S + i] = small[i * 3 + c] / 127.5 - 1;
  const res = await m.s.run({ input: new m.ort.Tensor("float32", x, [1, 3, S, S]) });
  const a = res[m.s.outputNames[0]].data; // 1×1×S×S，0~1

  // 底色：四个角的平均
  const bg = [0, 0, 0];
  const k = 8;
  for (const [cx, cy] of [[0, 0], [W - k, 0], [0, H - k], [W - k, H - k]])
    for (let y = cy; y < cy + k; y++) for (let xx = cx; xx < cx + k; xx++) for (let c = 0; c < 3; c++) bg[c] += full[(y * W + xx) * 3 + c] / (4 * k * k);

  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(S - 1, Math.max(0, ((y + 0.5) * S) / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(S - 1, y0 + 1), ty = fy - y0;
    for (let xx = 0; xx < W; xx++) {
      const fx = Math.min(S - 1, Math.max(0, ((xx + 0.5) * S) / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(S - 1, x0 + 1), tx = fx - x0;
      let al = (a[y0 * S + x0] * (1 - tx) + a[y0 * S + x1] * tx) * (1 - ty) + (a[y1 * S + x0] * (1 - tx) + a[y1 * S + x1] * tx) * ty;
      al = Math.min(1, Math.max(0, (al - 0.06) / 0.88)); // 去掉底色上的淡雾，主体保持不透明
      const i = y * W + xx;
      for (let c = 0; c < 3; c++) {
        const v = full[i * 3 + c];
        // 半透明处：观测色 = 前景·α + 底色·(1−α)，反推前景色
        out[i * 4 + c] = al > 0.02 ? Math.min(255, Math.max(0, (v - (1 - al) * bg[c]) / al)) : v;
      }
      out[i * 4 + 3] = Math.round(al * 255);
    }
  }
  await fsp.mkdir(path.dirname(dst), { recursive: true });
  const tmp = dst + ".tmp.png";
  await ff(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "-", "-frames:v", "1", "-y", tmp], out);
  await fsp.rename(tmp, dst);
  return dst;
}

/** 有缓存就直接用：faces/think.png → cut/think.png */
export async function cutoutCached(src, dst) {
  if (fs.existsSync(dst)) return dst;
  return cutout(src, dst);
}
