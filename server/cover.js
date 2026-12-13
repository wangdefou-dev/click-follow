// 视频封面：用已生成的表情人像套深色模板，无头 Chrome 截图出 JPG。不调生图接口，不花钱
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import subsetFont from "subset-font";
import puppeteer from "puppeteer-core";
import { ROOT } from "./config.js";

const FONT = path.join(ROOT, "assets/fonts/NotoSansSC.ttf");

// 三种尺寸：横版给 B站 / YouTube / X，竖版给抖音 / 视频号，3:4 给小红书
export const RATIOS = [
  { id: "h", label: "16:9", name: "横版", use: "B站、YouTube、X", W: 1920, H: 1080 },
  { id: "v", label: "9:16", name: "竖版", use: "抖音、视频号", W: 1080, H: 1920 },
  { id: "p", label: "3:4", name: "3比4", use: "小红书", W: 1080, H: 1440 },
];
export const TEMPLATES = [
  { id: "side", label: "左字右人", tip: "标题在一侧，人物在另一侧" },
  { id: "center", label: "人物居中", tip: "人物放大居中，标题压在下方" },
  { id: "block", label: "红块重点", tip: "标红的词放进红色色块" },
];
export const TITLE_MAX = 20;

// 估算宽度：中文和全角标点按 1 个字号，英文数字按 0.6
const units = (s) => [...s].reduce((w, c) => w + (/[⺀-￿]/.test(c) ? 1 : 0.6), 0);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** 拆成最多两行：用户自己换行就用他的；否则太长时在中间附近、优先标点后面断开，不拆开标红的词 */
export function splitTitle(title, mark, maxPerLine) {
  const lines = title.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  if (lines.length >= 2) return [lines[0], lines.slice(1).join("")];
  const t = lines[0] || "";
  if (units(t) <= maxPerLine) return [t];
  // 英文单词、数字连在一起不拆；只在词和词之间断
  const toks = t.match(/[A-Za-z0-9][A-Za-z0-9.+#%'’-]*\s*|\s+|./gu) || [];
  const at = mark ? t.indexOf(mark) : -1;
  let best = null, score = Infinity, pos = 0;
  for (let i = 1; i < toks.length; i++) {
    pos += toks[i - 1].length;
    if (at >= 0 && pos > at && pos < at + mark.length) continue; // 不拆开标红的词
    const a = t.slice(0, pos).trim(), b = t.slice(pos).trim();
    if (!a || !b || /^[，、。？！：；,.?!:;）)」』]/.test(b)) continue; // 标点不放行首
    const punct = /[，、。？！：；,.?!:;]$/.test(a) ? -1.5 : 0;
    const s = Math.max(units(a), units(b)) + punct; // 两行里较长那行越短越好
    if (s < score) { score = s; best = [a, b]; }
  }
  return best || [t];
}

// 标红：只标第一次出现、且在同一行里的
function markup(line, mark, used) {
  if (!mark || used.done) return esc(line);
  const i = line.indexOf(mark);
  if (i < 0) return esc(line);
  used.done = true;
  return esc(line.slice(0, i)) + `<em>${esc(mark)}</em>` + esc(line.slice(i + mark.length));
}

// 每个模板在每种尺寸下的排布：人物图（方图）位置和大小、标题区、字号上限
const LAYOUT = {
  side: {
    h: { you: [940, 0, 1080], text: { left: 100, top: 0, width: 900, height: 1080, align: "left", v: "center" }, max: 168, per: 6 },
    v: { you: [-100, 0, 1280], text: { left: 90, top: 150, width: 900, height: 560, align: "left", v: "center" }, max: 168, per: 6 },
    p: { you: [60, 0, 960], text: { left: 90, top: 90, width: 900, height: 400, align: "left", v: "center" }, max: 140, per: 7 },
  },
  center: {
    h: { you: [400, 0, 1120], text: { left: 100, top: 640, width: 1720, height: 380, align: "center", v: "end" }, max: 150, per: 10, shade: 0.5 },
    v: { you: [-260, 0, 1600], text: { left: 70, top: 1220, width: 940, height: 560, align: "center", v: "end" }, max: 160, per: 6, shade: 0.42 },
    p: { you: [-100, 0, 1280], text: { left: 70, top: 860, width: 940, height: 480, align: "center", v: "end" }, max: 140, per: 7, shade: 0.45 },
  },
  block: {
    h: { you: [-100, 0, 1080], flip: true, text: { left: 900, top: 0, width: 920, height: 1080, align: "left", v: "center" }, max: 156, per: 6 },
    v: { you: [-100, 0, 1280], text: { left: 90, top: 150, width: 900, height: 560, align: "left", v: "center" }, max: 156, per: 6 },
    p: { you: [60, 0, 960], text: { left: 90, top: 90, width: 900, height: 400, align: "left", v: "center" }, max: 132, per: 7 },
  },
};

function page(tpl, ratio, { title, mark, tag }) {
  const L = LAYOUT[tpl][ratio.id];
  const lines = splitTitle(title, mark, L.per);
  // 红块模板没指定标红的词时，把最后一行整行放进色块
  const blockMark = tpl === "block" ? (mark && title.includes(mark) ? mark : lines[lines.length - 1]) : mark;
  const used = {};
  const html = lines.map((l) => `<div class="ln">${markup(l, blockMark, used)}</div>`).join("");
  const pad = tpl === "block" ? 0.5 : 0; // 色块左右各多出 0.25 个字
  const longest = Math.max(...lines.map(units)) + pad;
  const byWidth = Math.floor(L.text.width / longest);
  const byHeight = Math.floor(L.text.height / (lines.length * 1.25 + (tag ? 0.9 : 0)));
  const size = Math.max(56, Math.min(L.max, byWidth, byHeight));
  const [yl, yb, ys] = L.you;
  const tagSize = Math.round(Math.max(34, Math.min(52, size * 0.34)));
  const T = L.text;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family:"Noto"; src:url("noto.ttf") format("truetype"); font-weight:100 900; }
* { margin:0; padding:0; box-sizing:border-box; }
html,body { width:${ratio.W}px; height:${ratio.H}px; overflow:hidden; background:#171415; }
body { position:relative; font-family:"Noto", sans-serif; color:#f6f1ea; }
#you { position:absolute; left:${yl}px; bottom:${yb}px; width:${ys}px; height:${ys}px; ${L.flip ? "transform:scaleX(-1);" : ""}
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 8%,#000 92%,transparent 100%),linear-gradient(to bottom,transparent 0,#000 8%);
  -webkit-mask-composite:source-in; mask-image:linear-gradient(to right,transparent 0,#000 8%,#000 92%,transparent 100%),linear-gradient(to bottom,transparent 0,#000 8%); mask-composite:intersect; }
#shade { position:absolute; left:0; right:0; bottom:0; height:${Math.round(ratio.H * (L.shade || 0))}px;
  background:linear-gradient(to bottom, rgba(23,20,21,0) 0, rgba(23,20,21,.82) 45%, #171415 100%); }
#txt { position:absolute; left:${T.left}px; top:${T.top}px; width:${T.width}px; height:${T.height}px; display:flex; flex-direction:column;
  justify-content:${T.v === "end" ? "flex-end" : "center"}; align-items:${T.align === "center" ? "center" : "flex-start"}; text-align:${T.align}; }
.ln { font-size:${size}px; font-weight:900; line-height:1.22; letter-spacing:-0.01em; white-space:nowrap; text-shadow:0 6px 30px rgba(0,0,0,.45); }
.ln em { font-style:normal; color:#ff4b2f; }
.block .ln em { color:#fff; background:#d63a22; padding:0 0.18em; margin:0 0.04em; border-radius:0.12em; box-decoration-break:clone; -webkit-box-decoration-break:clone; }
.tag { margin-top:${Math.round(size * 0.32)}px; display:inline-block; background:#b4321f; color:#fff; font-size:${tagSize}px; font-weight:800; line-height:1; padding:${Math.round(tagSize * 0.42)}px ${Math.round(tagSize * 0.7)}px; border-radius:999px; white-space:nowrap; }
</style></head><body class="${tpl}">
<img id="you" src="face.png">
<div id="shade"></div>
<div id="txt">${html}${tag ? `<div class="tag">${esc(tag)}</div>` : ""}</div>
</body></html>`;
}

// 无头浏览器：Docker 里用 HYPERFRAMES_BROWSER_PATH；本机找 Playwright 或 HyperFrames 下载的 headless shell
function browserPath() {
  const env = process.env.COVER_BROWSER_PATH || process.env.HYPERFRAMES_BROWSER_PATH;
  if (env) return env;
  const roots = [path.join(os.homedir(), "Library/Caches/ms-playwright"), path.join(os.homedir(), ".cache/ms-playwright"), path.join(os.homedir(), ".cache/hyperframes")];
  const found = [];
  const walk = (d, depth) => {
    if (depth > 4 || !fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (/^(chrome-headless-shell|headless_shell)$/.test(e.name)) found.push(p);
    }
  };
  roots.forEach((r) => walk(r, 0));
  if (!found.length) throw new Error("找不到无头浏览器，设置 COVER_BROWSER_PATH");
  return found.sort().at(-1);
}

// 封面同一时间只做一组，和片尾渲染分开排队（封面几秒就好，不用等片尾）
let queue = Promise.resolve();
const serial = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

/**
 * opts: { title, mark, tag, face }；facePng 为表情图路径
 * 在 outDir 写出 <模板>-<尺寸>.jpg，返回 [{ tpl, ratio, file }]
 */
export function renderCovers(facePng, outDir, opts) {
  return serial(async () => {
    const work = await fsp.mkdtemp(path.join(os.tmpdir(), "cover-"));
    let browser;
    try {
      const text = opts.title + (opts.tag || "") + "0123456789";
      await fsp.writeFile(path.join(work, "noto.ttf"), await subsetFont(await fsp.readFile(FONT), text, { targetFormat: "truetype" }));
      await fsp.copyFile(facePng, path.join(work, "face.png"));
      await fsp.rm(outDir, { recursive: true, force: true });
      await fsp.mkdir(outDir, { recursive: true });
      browser = await puppeteer.launch({ executablePath: browserPath(), headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--allow-file-access-from-files"] });
      const tab = await browser.newPage();
      const out = [];
      for (const t of TEMPLATES) {
        for (const r of RATIOS) {
          const file = `${t.id}-${r.id}.jpg`;
          await fsp.writeFile(path.join(work, "index.html"), page(t.id, r, opts));
          await tab.setViewport({ width: r.W, height: r.H, deviceScaleFactor: 1 });
          await tab.goto("file://" + path.join(work, "index.html"), { waitUntil: "load" });
          await tab.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
          await tab.screenshot({ path: path.join(outDir, file), type: "jpeg", quality: 90 });
          out.push({ tpl: t.id, ratio: r.id, file });
        }
      }
      return out;
    } finally {
      await browser?.close().catch(() => {});
      await fsp.rm(work, { recursive: true, force: true });
    }
  });
}
