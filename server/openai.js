// 用 OpenAI 图像编辑接口，把一张照片变成一组表情（透明背景 PNG）
import fs from "node:fs/promises";
import https from "node:https";
import http from "node:http";
import path from "node:path";
import { config } from "./config.js";
import { FACES } from "./platforms.js";

const COMMON = (bg) =>
  "Photorealistic studio photo of the exact same person as in the reference image. Keep the same face, identity, age, skin tone, " +
  "hairstyle, glasses (if any) and the same clothing. Framing: medium close-up from the waist up, head in the upper third, " +
  "person centered, body facing the camera. Soft, flattering studio light. No text, no logos, no extra people. " +
  (bg === "transparent"
    ? "Cut-out subject on a fully transparent background."
    : "Plain solid very dark charcoal background (#171415), completely flat, no gradient, no vignette.");

export const AVATAR_PROMPT =
  "Photorealistic head-and-shoulders profile picture of the exact same person as in the reference image, same face, hairstyle, glasses and clothing, " +
  "friendly natural smile, looking at the camera, face centered and filling most of the square frame, soft studio light, " +
  "plain solid dark charcoal background (#2b2627). No text.";

let transparentOk = true; // 模型不支持透明背景时自动改用纯色背景，之后都不再尝试

// 余额或额度用完时也返回 429，但重试没用
const NO_RETRY = new Set(["model_not_found", "credit_balance_exhausted", "insufficient_quota", "billing_hard_limit_reached"]);

class ImageError extends Error {}

// 不用全局 fetch：Node 24 的 undici 在连接中途出错时会抛出无法捕获的异常，直接把进程带崩
async function post(url, form, headers) {
  const req = new Request(url, { method: "POST", body: form }); // 只借它把 FormData 编码成 multipart
  const body = Buffer.from(await req.arrayBuffer());
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const r = (u.protocol === "http:" ? http : https).request(u, {
      method: "POST", timeout: 300_000,
      headers: { ...headers, "Content-Type": req.headers.get("content-type"), "Content-Length": body.length },
    }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
      res.on("error", reject);
    });
    r.on("timeout", () => r.destroy(new Error("生图接口超时")));
    r.on("error", reject);
    r.end(body);
  });
}
export { ImageError };

async function edit(photo, prompt, { transparent }) {
  const form = new FormData();
  form.append("model", config.imageModel);
  form.append("image", new Blob([photo.data], { type: photo.type }), photo.name);
  form.append("prompt", prompt);
  form.append("size", "1024x1024");
  form.append("quality", config.imageQuality);
  form.append("background", transparent ? "transparent" : "opaque");
  form.append("output_format", "png");
  const r = await post(`${config.openaiBase}/images/edits`, form, { Authorization: `Bearer ${config.openaiKey}` });
  let j = {};
  try { j = JSON.parse(r.text); } catch {}
  if (r.status < 200 || r.status >= 300 || !j?.data?.[0]?.b64_json) {
    const msg = j?.error?.message || `HTTP ${r.status}`;
    const e = new ImageError(msg);
    e.code = j?.error?.code;
    e.status = r.status;
    throw e;
  }
  return Buffer.from(j.data[0].b64_json, "base64");
}

async function one(photo, prompt, bgAware) {
  if (bgAware && transparentOk) {
    try {
      return await edit(photo, prompt(true), { transparent: true });
    } catch (e) {
      if (e.status === 400 && /background|transparen/i.test(e.message)) transparentOk = false;
      else throw e;
    }
  }
  return edit(photo, prompt(false), { transparent: false });
}

/** 生成全部表情和头像，每张生成完调用 onFace(id) */
export async function generateFaces(photoPath, outDir, onFace) {
  const data = await fs.readFile(photoPath);
  const ext = path.extname(photoPath).slice(1).replace("jpg", "jpeg");
  const photo = { data, type: `image/${ext}`, name: path.basename(photoPath) };
  await fs.mkdir(outDir, { recursive: true });

  if (config.mockDir) { // 本地调试
    for (const f of [...FACES, { id: "avatar" }]) {
      await new Promise((r) => setTimeout(r, 300));
      await fs.copyFile(path.join(config.mockDir, `${f.id}.png`), path.join(outDir, `${f.id}.png`));
      onFace(f.id);
    }
    return;
  }
  if (!config.openaiKey) throw new ImageError("服务器没有配置 OPENAI_API_KEY");

  const tasks = [
    ...FACES.map((f) => ({ id: f.id, run: () => one(photo, (t) => `${COMMON(t ? "transparent" : "solid")} Expression and pose: ${f.prompt}.`, true) })),
    { id: "avatar", run: () => one(photo, () => AVATAR_PROMPT, false) },
  ];
  // 同时最多 3 张，避免触发频率限制
  let i = 0, failed = null;
  const worker = async () => {
    while (i < tasks.length && !failed) {
      const t = tasks[i++];
      for (let attempt = 0; ; attempt++) {
        try {
          await fs.writeFile(path.join(outDir, `${t.id}.png`), await t.run());
          onFace(t.id);
          break;
        } catch (e) {
          const retry = !NO_RETRY.has(e.code) && (e.status === 429 || e.status >= 500 || !e.status) && attempt < 2;
          if (!retry) { failed = e; return; }
          await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
        }
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (failed) throw failed;
}

// 把接口报错翻成用户看得懂的话
export function explain(e) {
  const m = String(e?.message || e);
  if (e?.code === "moderation_blocked" || /safety|moderation/i.test(m)) return "这张照片没有通过图片安全审核，换一张清晰的本人正面照试试。";
  if (NO_RETRY.has(e?.code)) return "站点的生图余额用完了，站长充值后就能用，请晚点再来。";
  if (e?.status === 429) return "生图服务现在太忙，过几分钟再试。";
  if (e?.code === "model_not_found") return "站点的生图模型暂时不可用，请联系站长。";
  if (e?.status === 401) return "服务器的生图密钥失效了，请联系站长。";
  if (!(e instanceof ImageError)) return "连接生图服务时网络中断了，请重新上传试试。";
  return "生成失败：" + m.slice(0, 200);
}
