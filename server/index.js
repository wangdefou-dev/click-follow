// 点开就关注服务入口
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { getConnInfo } from "@hono/node-server/conninfo";
import { bodyLimit } from "hono/body-limit";
import { ROOT, config } from "./config.js";
import { jobs, quota, quotaText, useQuota, refundQuota } from "./db.js";
import { cutoutCached } from "./matte.js";
import { FACES, FACE_IDS, PLATFORM } from "./platforms.js";
import { zipStore } from "./zip.js";
import { generateFaces, explain } from "./openai.js";
import { renderJob, enqueue } from "./render.js";
import { renderCovers, TITLE_MAX, TEMPLATES, RATIOS } from "./cover.js";
import { homePage, studioPage, sharePage, notFoundPage, zipName } from "./pages.js";
import { INDEXABLE, robotsTxt, sitemapXml, llmsTxt, llmsFullTxt } from "./seo.js";

const JOBS = path.join(config.dataDir, "jobs");
fs.mkdirSync(JOBS, { recursive: true });
const app = new Hono();
const ID = /^[a-f0-9]{16}$/;
const jobDir = (id) => path.join(JOBS, id);

const NOINDEX = "noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai";
app.use("*", async (c, next) => {
  await next();
  if (!INDEXABLE.test(c.req.path)) c.header("X-Robots-Tag", NOINDEX); // 只有首页和公开资料让收录
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
});

function clientIp(c) {
  if (config.ipHeader) {
    const h = c.req.header(config.ipHeader);
    if (h) return h.split(",")[0].trim();
  }
  return getConnInfo(c).remote.address || "unknown";
}

async function turnstileOk(token, ip) {
  if (!config.turnstileSecret) return true;
  if (!token) return false;
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body: new URLSearchParams({ secret: config.turnstileSecret, response: token, remoteip: ip }),
  }).then((r) => r.json()).catch(() => ({}));
  return !!r.success;
}

// 识别图片真实格式，不信文件后缀
function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

const authed = (c, job) => {
  const t = c.req.header("x-job-token") || "";
  return job && t.length === job.token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(job.token));
};

// ---------- 页面 ----------
app.get("/", (c) => c.html(homePage(quota(clientIp(c)))));
app.get("/j/:id", (c) => {
  const id = c.req.param("id");
  return ID.test(id) && jobs.get(id) ? c.html(studioPage(id)) : c.html(notFoundPage(), 404);
});
app.get("/s/:id", (c) => {
  const id = c.req.param("id");
  const job = ID.test(id) && jobs.get(id);
  return job ? c.html(sharePage(id, job)) : c.html(notFoundPage(), 404);
});
app.get("/robots.txt", (c) => c.text(robotsTxt()));
app.get("/sitemap.xml", (c) => c.body(sitemapXml(), 200, { "Content-Type": "application/xml; charset=utf-8" }));
app.get("/llms.txt", (c) => c.body(llmsTxt(), 200, { "Content-Type": "text/markdown; charset=utf-8" }));
app.get("/llms-full.txt", (c) => c.body(llmsFullTxt(), 200, { "Content-Type": "text/markdown; charset=utf-8" }));

// ---------- 接口 ----------
app.post("/api/jobs", bodyLimit({ maxSize: (config.maxUploadMb + 1) * 1024 * 1024, onError: (c) => c.json({ error: `照片不能超过 ${config.maxUploadMb}MB` }, 413) }), async (c) => {
  const ip = clientIp(c);
  const form = await c.req.parseBody();
  if (form.consent !== "on") return c.json({ error: "请先确认这是你本人的照片" }, 400);
  if (!(await turnstileOk(form["cf-turnstile-response"], ip))) return c.json({ error: "人机验证没通过，刷新页面再试" }, 400);
  const q = quota(ip);
  if (!q.ok) return c.json({ error: quotaText(q) }, 429);
  const file = form.photo;
  if (!(file instanceof File) || !file.size) return c.json({ error: "请选择一张照片" }, 400);
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) return c.json({ error: "只支持 JPG、PNG、WebP 照片" }, 400);

  const id = crypto.randomBytes(8).toString("hex");
  const token = crypto.randomBytes(16).toString("hex");
  const dir = jobDir(id);
  await fsp.mkdir(dir, { recursive: true });
  const photo = path.join(dir, `photo.${ext}`);
  await fsp.writeFile(photo, buf);
  jobs.create(id, token, ip);
  useQuota(ip);

  const got = [];
  generateFaces(photo, path.join(dir, "faces"), (f) => { got.push(f); jobs.set(id, { faces: got }); })
    .then(() => jobs.set(id, { stage: "ready" }))
    .catch((e) => { console.error(id, e); refundQuota(ip); jobs.set(id, { stage: "faces_failed", error: explain(e) }); })
    .finally(() => fsp.rm(photo, { force: true })); // 原照片用完就删
  return c.json({ id, token });
});

app.get("/api/jobs/:id", (c) => {
  const job = jobs.get(c.req.param("id"));
  if (!job) return c.json({ error: "不存在或已过期" }, 404);
  const own = authed(c, job);
  return c.json({
    stage: job.stage, error: job.error, faces: job.faces, total: FACE_IDS.length + 1, progress: job.progress,
    outputs: job.outputs, rendersLeft: config.rendersPerJob - job.renders, settings: own ? job.settings : null, own,
    cover: own ? job.cover : null, expires: job.created_at + config.faceDays * 86400_000,
  });
});

app.post("/api/jobs/:id/render", bodyLimit({ maxSize: 30 * 1024 * 1024, onError: (c) => c.json({ error: "录音文件不能超过 25MB" }, 413) }), async (c) => {
  const id = c.req.param("id");
  const job = jobs.get(id);
  if (!job) return c.json({ error: "不存在或已过期" }, 404);
  if (!authed(c, job)) return c.json({ error: "只有生成这组表情的浏览器才能出片" }, 403);
  if (!["ready", "done", "render_failed"].includes(job.stage)) return c.json({ error: "现在还不能出片" }, 409);
  if (job.renders >= config.rendersPerJob) return c.json({ error: `每组表情最多出 ${config.rendersPerJob} 次片尾` }, 429);

  const form = await c.req.parseBody();
  let list;
  try { list = JSON.parse(form.platforms || "[]"); } catch { list = []; }
  const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
  const platforms = list
    .filter((p) => PLATFORM[p.id] && FACE_IDS.includes(p.face))
    .map((p) => ({ id: p.id, name: clean(p.name, 24), desc: clean(p.desc, 40), face: p.face }))
    .filter((p) => p.name);
  if (!platforms.length) return c.json({ error: "至少选一个平台，并填上账号名" }, 400);

  let voice = null;
  const key = clean(form.fishKey, 200);
  if (key) {
    const s = form.sample;
    if (!(s instanceof File) || s.size < 20_000) return c.json({ error: "加口播需要上传一段 10 秒以上的录音" }, 400);
    const sample = path.join(jobDir(id), "sample" + (path.extname(s.name) || ".mp3"));
    await fsp.writeFile(sample, Buffer.from(await s.arrayBuffer()));
    voice = { key, sample, mime: s.type };
  }
  const settings = { platforms, spoken: clean(form.spoken, 24) };
  jobs.set(id, { stage: "rendering", error: null, progress: "排队中", renders: job.renders + 1, settings });
  enqueue(async () => {
    try {
      const outputs = await renderJob(jobDir(id), { ...settings, voice }, (m) => jobs.set(id, { progress: m }));
      jobs.set(id, { stage: "done", outputs, progress: null });
      await fsp.rm(path.join(jobDir(id), "bundle.zip"), { force: true });
    } catch (e) {
      console.error(id, e);
      jobs.set(id, { stage: "render_failed", progress: null, error: "出片失败：" + String(e.message || e).slice(0, 200) });
    }
  });
  return c.json({ ok: true });
});

// 做封面：用已有表情套模板，几秒出图，不占生成次数
const coverBusy = new Set();
app.post("/api/jobs/:id/cover", bodyLimit({ maxSize: 16 * 1024 }), async (c) => {
  const id = c.req.param("id");
  const job = jobs.get(id);
  if (!job) return c.json({ error: "不存在或已过期" }, 404);
  if (!authed(c, job)) return c.json({ error: "只有生成这组表情的浏览器才能做封面" }, 403);
  if (!job.faces.length || job.stage === "faces" || job.stage === "faces_failed") return c.json({ error: "表情还没做好" }, 409);
  const b = await c.req.json().catch(() => ({}));
  const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u0009\u000b-\u001f<>]/g, "").trim().slice(0, n);
  const title = clean(b.title, TITLE_MAX + 4).split("\n").slice(0, 2).join("\n");
  if (!title.replace(/\s/g, "")) return c.json({ error: "先填封面标题" }, 400);
  if ([...title.replace(/\s/g, "")].length > TITLE_MAX) return c.json({ error: `标题最多 ${TITLE_MAX} 个字，封面字越少越有人点` }, 400);
  const face = FACE_IDS.includes(b.face) && job.faces.includes(b.face) ? b.face : null;
  if (!face) return c.json({ error: "选一个表情" }, 400);
  const mark = clean(b.mark, 12).replace(/\n/g, ""), tag = clean(b.tag, 16).replace(/\n/g, "");
  if (coverBusy.has(id)) return c.json({ error: "上一组封面还在做，稍等几秒" }, 429);
  coverBusy.add(id);
  try {
    const facePng = path.join(jobDir(id), `faces/${face}.png`);
    // 亮色模板要抠图；抠图出错就只出深色模板，不让整组失败
    const cut = await cutoutCached(facePng, path.join(jobDir(id), `cut/${face}.png`)).catch((e) => { console.error(id, "cutout", e); return null; });
    const list = await renderCovers({ face: facePng, cut }, path.join(jobDir(id), "covers"), { title, mark, tag });
    const cover = { title, mark, tag, face, files: list, v: Date.now() };
    jobs.set(id, { cover });
    await fsp.rm(path.join(jobDir(id), "bundle.zip"), { force: true }); // 封面变了，旧包作废
    return c.json(cover);
  } catch (e) {
    console.error(id, "cover", e);
    return c.json({ error: "封面生成失败，稍后再试" }, 500);
  } finally {
    coverBusy.delete(id);
  }
});

// ---------- 全部打包：表情 + 封面 + 片尾视频，有什么打什么，下载时现打并缓存 ----------
const zipping = new Map();
async function packAll(id) {
  const dir = jobDir(id), zip = path.join(dir, "bundle.zip"); // 内部缓存名；旧版 all.zip 不含封面，不再用
  if (await fsp.stat(zip).catch(() => null)) return zip;
  if (!zipping.has(id)) zipping.set(id, (async () => {
    const job = jobs.get(id), list = [];
    const put = async (name, src) => { if (await fsp.stat(src).catch(() => null)) list.push({ name, path: src }); };
    for (const f of FACES) await put(`表情/${f.label}.png`, path.join(dir, "faces", `${f.id}.png`));
    await put("表情/头像.png", path.join(dir, "faces", "avatar.png"));
    for (const x of job?.cover?.files || []) {
      const t = TEMPLATES.find((t) => t.id === x.tpl), r = RATIOS.find((r) => r.id === x.ratio);
      await put(`封面/${t?.label || x.tpl}-${r?.name || x.ratio}.jpg`, path.join(dir, "covers", x.file));
    }
    for (const o of job?.outputs || []) await put(`片尾视频/${o.file}`, path.join(dir, "out", o.file));
    await zipStore(list, zip + ".tmp");
    await fsp.rename(zip + ".tmp", zip);
  })().finally(() => zipping.delete(id)));
  await zipping.get(id);
  return zip;
}

// ---------- 文件 ----------
const TYPES = { ".mp4": "video/mp4", ".jpg": "image/jpeg", ".png": "image/png", ".zip": "application/zip" };
app.get("/files/:id/:a/:b?", async (c) => {
  const { id, a, b } = c.req.param();
  if (!ID.test(id)) return c.notFound();
  const rel = b ? `${a}/${b}` : a;
  if (!/^(all\.zip|faces\/[a-z]+\.png|covers\/[a-z]+-[a-z]\.jpg|out\/[^/]+\.(mp4|jpg))$/.test(rel)) return c.notFound();
  const file = path.join(jobDir(id), rel === "all.zip" ? "bundle.zip" : rel);
  if (!file.startsWith(jobDir(id) + path.sep)) return c.notFound();
  if (rel === "all.zip") {
    const job = jobs.get(id);
    if (!job || job.stage === "faces" || job.stage === "faces_failed") return c.notFound();
    try { await packAll(id); } catch (e) { console.error(id, "zip", e); return c.text("打包失败，稍后再试", 500); }
  }
  const st = await fsp.stat(file).catch(() => null);
  if (!st) return c.notFound();
  const type = TYPES[path.extname(file)] || "application/octet-stream";
  const range = c.req.header("range");
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": rel === "all.zip" ? "no-store" : "private, max-age=3600" };
  if (rel === "all.zip") { const n = zipName(id, jobs.get(id)); headers["Content-Disposition"] = `attachment; filename="${encodeURIComponent(n)}"; filename*=UTF-8''${encodeURIComponent(n)}`; }
  if (range && type === "video/mp4") {
    const [s, e] = range.replace("bytes=", "").split("-").map((x) => (x ? Number(x) : undefined));
    const start = s ?? 0, end = Math.min(e ?? st.size - 1, st.size - 1);
    return new Response(fs.createReadStream(file, { start, end }), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(fs.createReadStream(file), { headers: { ...headers, "Content-Length": String(st.size) } });
});

// 静态文件缓存：示例和图标一周，样式脚本一小时（文件名不带版本号，不能缓存太久）
app.use("/*", async (c, next) => {
  await next();
  if (c.res.status !== 200 || c.res.headers.get("Cache-Control")) return;
  if (/^\/(demo\/|og\.png|favicon|apple-touch-icon|icon-)/.test(c.req.path)) c.header("Cache-Control", "public, max-age=604800");
  else if (/\.(css|js|webmanifest)$/.test(c.req.path)) c.header("Cache-Control", "public, max-age=3600");
});
app.use("/*", serveStatic({ root: path.relative(process.cwd(), path.join(ROOT, "public")) || "." }));
app.notFound((c) => c.html(notFoundPage(), 404));

// 过期清理：每小时一次。表情和封面留 faceDays 天；片尾视频体积大，出片后留 retainDays 天
async function cleanup() {
  for (const id of jobs.old(Date.now() - config.faceDays * 86400_000)) {
    await fsp.rm(jobDir(id), { recursive: true, force: true });
    jobs.remove(id);
  }
  for (const id of jobs.withVideos()) {
    const st = await fsp.stat(path.join(jobDir(id), "out")).catch(() => null);
    if (st && st.mtimeMs > Date.now() - config.retainDays * 86400_000) continue;
    await fsp.rm(path.join(jobDir(id), "out"), { recursive: true, force: true });
    for (const z of ["all.zip", "bundle.zip"]) await fsp.rm(path.join(jobDir(id), z), { force: true });
    const job = jobs.get(id);
    jobs.set(id, { outputs: [], ...(job?.stage === "done" ? { stage: "ready" } : {}) });
  }
}
setInterval(cleanup, 3600_000).unref();
cleanup();

// 重启时把卡在半路的任务标成失败，并退还次数
{
  const { db } = await import("./db.js");
  for (const j of db.prepare("SELECT id, ip FROM jobs WHERE stage='faces'").all()) refundQuota(j.ip);
  db.prepare("UPDATE jobs SET renders=MAX(0,renders-1) WHERE stage='rendering'").run();
  for (const s of ["faces", "rendering"])
    db.prepare("UPDATE jobs SET stage=?, error=? WHERE stage=?").run(s === "faces" ? "faces_failed" : "render_failed", "服务重启打断了这次生成，请重试", s);
}

// 兜底：undici 内部的流状态错误不该让整个服务退出（其他未知异常照常退出，由 Docker 拉起）
process.on("uncaughtException", (e) => {
  if (e?.code === "ERR_INVALID_STATE") { console.error("已忽略的内部流错误", e); return; }
  console.error(e);
  process.exit(1);
});

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (i) => console.log(`点开就关注已启动：http://${config.host}:${i.port}`));
