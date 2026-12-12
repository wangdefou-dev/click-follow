// 可选口播：用用户自己的 Fish Audio 密钥，上传一段录音临时克隆声音，合成完就删除这个声音模型
import fs from "node:fs/promises";
import { config } from "./config.js";

const API = "https://api.fish.audio";

export class FishError extends Error {}

async function call(key, url, init) {
  const r = await fetch(API + url, { ...init, headers: { Authorization: `Bearer ${key}`, ...(init.headers || {}) } });
  if (!r.ok) {
    const body = (await r.text()).slice(0, 200);
    const hint = { 401: "Fish Audio 密钥不对", 402: "Fish Audio 账户余额不足", 429: "Fish Audio 请求太频繁" }[r.status] || `Fish Audio 返回 ${r.status}`;
    throw new FishError(`${hint}：${body}`);
  }
  return r;
}

export async function createVoice(key, samplePath, mime) {
  const form = new FormData();
  form.append("type", "tts");
  form.append("title", "endcard-" + Date.now());
  form.append("train_mode", "fast");
  form.append("visibility", "private");
  form.append("enhance_audio_quality", "true");
  form.append("voices", new Blob([await fs.readFile(samplePath)], { type: mime || "audio/mpeg" }), "sample");
  const r = await call(key, "/model", { method: "POST", body: form });
  const j = await r.json();
  return j._id;
}

export async function deleteVoice(key, id) {
  try { await call(key, `/model/${id}`, { method: "DELETE" }); } catch { /* 删不掉也不影响出片 */ }
}

export async function speak(key, voiceId, text, dst) {
  const r = await call(key, "/v1/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json", model: config.fishModel },
    body: JSON.stringify({ text, reference_id: voiceId, format: "wav", sample_rate: 44100, normalize: true, latency: "normal", prosody: { speed: 1.15, volume: 0 } }),
  });
  await fs.writeFile(dst, Buffer.from(await r.arrayBuffer()));
}
