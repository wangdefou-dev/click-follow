// 服务端拼的页面：首页、工作台、成片页
import fs from "node:fs";
import path from "node:path";
import { ROOT, config } from "./config.js";
import { FACES, PLATFORMS } from "./platforms.js";
import { RATIOS, TEMPLATES, TITLE_MAX } from "./cover.js";
import { quotaText } from "./db.js";
import { SITE_NAME, REPO, AUTHOR_URL as SITE, X_URL as X, faqs, homeJsonLd } from "./seo.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const X_ICON = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`;
const LOGO = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#b4321f"/><path d="M24 19 L46 32 L24 45 Z" fill="#fffdf9"/></svg>';

const NOINDEX = "noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai";
function layout({ title, desc, path, body, nav = "home", script = "", index = false, jsonld = [] }) {
  const url = config.siteUrl + path;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${index ? "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" : NOINDEX}">
<meta name="author" content="得否">
<meta name="referrer" content="no-referrer">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="zh_CN">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(config.siteUrl)}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${SITE_NAME}：一张照片，封面和片尾都有了">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@wangdefou">
<meta name="twitter:creator" content="@wangdefou">
<meta name="theme-color" content="#f6f3ee">
<link rel="stylesheet" href="/style.css">
${jsonld.map((d) => `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body>
<header class="top"><div class="wrap">
  <a class="brand" href="/">${LOGO}点开就关注</a>
  <nav><a href="/" class="${nav === "home" ? "on" : ""}">首页</a><a href="${REPO}" rel="noopener">开源代码</a><a href="${SITE}" rel="noopener">得否</a><a href="${X}" rel="noopener" class="x" aria-label="在 X 上关注得否">${X_ICON}<span>关注</span></a></nav>
</div></header>
<main>${body}</main>
<footer><div class="wrap"><span>点开就关注 · <a href="${SITE}" rel="noopener">得否</a>出品</span><a href="${X}" rel="noopener">X @wangdefou</a><a href="${REPO}" rel="noopener">GitHub 开源（MIT）</a><span>照片用完即删，表情保留 ${config.faceDays} 天，片尾视频保留 ${config.retainDays} 天</span></div></footer>
<div id="lb" hidden><img alt="大图" width="1024" height="1024"></div>
<script src="/common.js" defer></script>
${script}
</body>
</html>`;
}

// 首页演示视频放在 public/demo/（不进仓库），没有就不显示这一块
const hasDemo = () => fs.existsSync(path.join(ROOT, "public/demo/douyin.mp4"));
// 首页封面示例：深色、亮色各挑一种，三个尺寸一排
const DEMO_COVER_TPLS = [["side", "深色"], ["red", "亮色"]];
const hasDemoCovers = () => DEMO_COVER_TPLS.every(([t]) => RATIOS.every((r) => fs.existsSync(path.join(ROOT, `public/demo/covers/${t}-${r.id}.webp`))));
const DEMO_SIZE = { h: [1280, 720], v: [540, 960], p: [600, 800] };
const hasDemoFaces = () => FACES.every((f) => fs.existsSync(path.join(ROOT, `public/demo/faces/${f.id}.webp`)));

export function homePage(q) {
  const ts = config.turnstileSite ? `<div class="cf-turnstile" data-sitekey="${esc(config.turnstileSite)}" data-theme="light" style="margin-top:12px"></div>` : "";
  const left = quotaText(q, true);
  const body = `
<div class="wrap hero">
  <div>
    <h1><span>封面让人点开</span><span><em>片尾让人关注</em></span></h1>
    <p class="lead"><span>传一张照片，先做出 8 种 YouTube 风格表情包</span><span>每期输入标题，六种版式、三个尺寸的封面一起出</span><span>六个平台的引导关注片尾，一次做好</span></p>
    <div class="steps">
      <div class="step"><span class="no">01</span><h2 class="step-t">出表情包</h2><p>正脸半身照效果最好</p></div>
      <div class="step"><span class="no">02</span><h2 class="step-t">做封面</h2><p>输入标题，六种版式</p></div>
      <div class="step"><span class="no">03</span><h2 class="step-t">做片尾</h2><p>六个平台一次做好</p></div>
    </div>
  </div>
  <form class="panel" id="up" autocomplete="off">
    <h2>上传照片</h2>
    <p class="muted small" style="margin:0 0 14px">JPG、PNG 或 WebP，大图会自动压缩</p>
    <label class="drop" id="drop"><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required>
      <span id="dropText"><b>点这里选照片</b><br><span class="muted small">也可以直接拖进来</span></span></label>
    <label class="check"><input type="checkbox" name="consent" required>本人照片，同意用来生成封面和片尾。</label>
    ${ts}
    <div class="bar"><button class="btn btn-accent" ${q.ok ? "" : "disabled"}>开始生成</button><span class="muted small">${left}</span></div>
    <p class="err" id="err" hidden></p>
  </form>
</div>
${hasDemo() ? `<section class="alt" style="margin-top:clamp(48px,6vw,88px)"><div class="wrap">
  <h2>做出来是这样的</h2>
  ${hasDemoFaces() ? `<h3 class="demo-h">表情：一张照片 8 种表情</h3>
  <div class="demo-faces">${FACES.map((f) => `<figure><img class="zoom" src="/demo/faces/${f.id}.webp" alt="${f.label}" width="768" height="768" loading="lazy"><figcaption>${f.label}</figcaption></figure>`).join("")}</div>
  ${hasDemoCovers() ? `<h3 class="demo-h">封面：输入标题，深浅六种版式，每种三个尺寸</h3>
  ${DEMO_COVER_TPLS.map(([id, tone]) => {
    const t = TEMPLATES.find((x) => x.id === id);
    return `<p class="demo-cv-h">${t.label}<small>${tone}</small></p><div class="demo-covers">` + RATIOS.map((r) => {
      const [w, h] = DEMO_SIZE[r.id];
      return `<figure style="flex-grow:${(r.W / r.H).toFixed(4)}"><img class="zoom" src="/demo/covers/${id}-${r.id}.webp" alt="${t.label}封面示例 ${r.label}" width="${w}" height="${h}" loading="lazy"><figcaption><b>${r.label}</b>${r.use}</figcaption></figure>`;
    }).join("") + "</div>";
  }).join("")}` : ""}
  <h3 class="demo-h">批量片尾：六个平台一次做好</h3>` : ""}
  <p class="muted" style="margin:0 0 16px">竖版给抖音、视频号、小红书，横版给 B站、YouTube、X。每个平台的引导动作都不一样。</p>
  <div class="demo">
    <video src="/demo/douyin.mp4" poster="/demo/douyin.jpg" controls playsinline preload="none" width="1080" height="1920" aria-label="抖音竖版片尾示例"></video>
    <video src="/demo/bilibili.mp4" poster="/demo/bilibili.jpg" controls playsinline preload="none" width="1920" height="1080" aria-label="B站横版片尾示例"></video>
  </div>
</div></section>` : ""}
<section><div class="wrap">
  <h2>常见问题</h2>
  <div class="faq">${faqs().map(({ q, a }) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>
</div></section>`;
  return layout({
    title: "点开就关注：一张照片做表情包、视频封面和各平台引导关注片尾",
    desc: "封面让人点开，片尾让人关注。上传一张本人照片，生成 8 种 YouTube 风格表情包，每期输入标题出六种版式、三个尺寸的视频封面，再一次做好六个平台的引导关注片尾。免费开源。",
    path: "/", body, index: true, jsonld: homeJsonLd(),
    script: (config.turnstileSite ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : "") + '<script src="/home.js" defer></script>',
  });
}

export function studioPage(id) {
  const plats = PLATFORMS.map((p) => ({ id: p.id, label: p.label, orient: p.orient }));
  const body = `
<section><div class="wrap">
  <h1 style="font-size:clamp(28px,3.4vw,42px)">你的<em>封面和片尾</em></h1>
  <p class="status" id="status" style="margin-top:14px"></p>
  <div class="studio">
  <div class="studio-main">
  <div class="step-row" id="stepRow" hidden>
  <div class="step-tabs" role="tablist" id="stepTabs">
    <button type="button" role="tab" data-step="faces" aria-selected="true"><span>1</span>表情包</button>
    <button type="button" role="tab" data-step="cover" aria-selected="false"><span>2</span>做封面</button>
    <button type="button" role="tab" data-step="end" aria-selected="false"><span>3</span>做片尾</button>
  </div>
  <a class="btn btn-accent" id="allZip" href="/files/${id}/all.zip" download="点开就关注-${id}.zip">全部打包下载</a>
  </div>
  <div id="paneFaces" role="tabpanel">
    <p class="muted" id="facesTip" hidden style="margin:0 0 16px">从你的照片做出的 8 个表情，封面和片尾都从这里挑。点图看大图，也可以单独下载。</p>
    <div class="faces" id="faces"></div>
    <div class="bar" id="facesNext" hidden><button type="button" class="btn btn-accent" data-goto="cover">下一步：做封面</button></div>
  </div>
  <div id="paneCover" role="tabpanel" hidden>
  <form id="coverForm" hidden>
    <p class="muted" style="margin:0 0 16px">填这期视频的标题，一次出深色、亮色六种版式，每种三个尺寸。不占生成次数，以后每期视频都可以回来做。</p>
    <div class="panel cover-panel">
      <div class="row2">
        <label class="field"><span>标题（${TITLE_MAX} 字以内，越短越好；想自己断行就按回车）</span><textarea id="cvTitle" rows="2" maxlength="${TITLE_MAX + 4}" placeholder="比如：Claude Code 真的值得买吗？"></textarea></label>
        <div>
          <label class="field"><span>标红的词（选填，要和标题里的字一样）</span><input id="cvMark" maxlength="12" placeholder="比如：值得买"></label>
          <label class="field"><span>小标签（选填，比如期数、栏目名）</span><input id="cvTag" maxlength="16" placeholder="比如：得否实测"></label>
        </div>
      </div>
      <span class="field"><span>用哪个表情</span></span>
      <div class="pick" id="cvFace"></div>
      <div class="bar" style="margin-top:16px"><button class="btn btn-accent" id="cvGo">生成封面</button><button type="button" class="btn btn-line" data-view="cover:res" id="cvSeen" hidden>看上次的封面</button><button type="button" class="btn btn-line" data-goto="end">下一步：做片尾</button><span class="muted small" id="cvState"></span></div>
      <p class="err" id="cvErr" hidden></p>
    </div>
  </form>
  <div id="cvRes" hidden>
    <div class="res-bar"><button type="button" class="btn btn-line" data-view="cover:set">← 改标题</button><p class="res-t" id="cvResT"></p><button type="button" class="btn btn-accent" data-goto="end">下一步：做片尾</button></div>
    <div id="cvOut"></div>
  </div>
  </div>
  <div id="paneEnd" role="tabpanel" hidden>
  <form id="cfg" hidden>
    <p class="muted" style="margin:0 0 16px">先在这里填一次，会同步到所有平台；个别平台不一样再单独改。不想要的平台取消勾选。</p>
    <div class="row2 panel" style="padding:18px 20px;margin-bottom:16px">
      <label class="field"><span>账号名</span><input id="allName" maxlength="24" placeholder="比如：得否"></label>
      <label class="field"><span>第二行（简介或 @用户名）</span><input id="allDesc" maxlength="40" placeholder="比如：每天学一点用得上的AI工具"></label>
    </div>
    <div class="plats" id="plats"></div>
    <details class="more" id="voiceBox">
      <summary>加上你自己的口播（可选，用你的 Fish Audio 密钥）</summary>
      <p class="muted small">上传一段 10–60 秒、只有你一个人说话的清晰录音，用 Fish Audio 临时克隆你的声音念片尾，念完就删除这个声音。密钥只用这一次，不会保存。不填就只出无口播版（带音效）。</p>
      <div class="row2">
        <label class="field"><span>Fish Audio 密钥</span><input id="fishKey" type="password" autocomplete="off"></label>
        <label class="field"><span>名字读法（念错时改成同音字，比如 得否→德否）</span><input id="spoken" maxlength="24"></label>
      </div>
      <label class="field"><span>录音文件（MP3、WAV、M4A）</span><input id="sample" type="file" accept="audio/*"></label>
    </details>
    <div class="bar"><button class="btn btn-accent" id="go">生成片尾</button><button type="button" class="btn btn-line" data-view="end:res" id="endSeen" hidden>看上次的片尾</button><span class="muted small" id="left"></span></div>
    <p class="err" id="err" hidden></p>
  </form>
  <div id="endRes" hidden>
    <div class="res-bar"><button type="button" class="btn btn-line" data-view="end:set">← 改设置</button><p class="res-t" id="endResT"></p><button type="button" class="btn btn-line" data-goto="cover">回去做封面</button></div>
    <div id="result"></div>
  </div>
  </div>
  </div>
  </div>
</div></section>`;
  return layout({
    title: "封面和片尾工作台 · 点开就关注", desc: "查看生成的表情，输入标题一键出三种尺寸的视频封面，再填各平台账号名批量生成引导关注片尾。", path: `/j/${id}`, nav: "", body,
    script: `<script>window.JOB=${JSON.stringify({ id, faces: FACES.map((f) => ({ id: f.id, label: f.label })), plats, ratios: RATIOS.map(({ id, label, name, use, W, H }) => ({ id, label, name, use, W, H })), tpls: TEMPLATES, videoDays: config.retainDays })}</script><script src="/studio.js" defer></script>`,
  });
}

// 全部打包的文件名：带上账号名（出过片尾才有），没有就用工坊名加编号
export function zipName(id, job) {
  const n = String(job?.settings?.platforms?.find((p) => p.name)?.name || "").replace(/[\\/:*?"<>|\s]+/g, "").slice(0, 24);
  return n ? `${n}-表情封面片尾.zip` : `点开就关注-${id}.zip`;
}

// 成片页（公开链接）：紧凑网格、卡片右上角下载、点图放大、全部打包
export function resultBlock(id, job) {
  const f = (name) => `/files/${id}/${encodeURIComponent(name)}`;
  const vcard = (o) => {
    const m = Math.floor(o.duration / 60), s = Math.round(o.duration % 60);
    return `<div class="card"><div class="hd"><b>${esc(o.label)}</b><span>${o.voiced ? "有口播" : "无口播"} · ${m}:${String(s).padStart(2, "0")}</span><a class="chip" href="${f("out/" + o.file)}" download="${esc(o.file)}">下载</a></div>` +
      `<video src="${f("out/" + o.file)}" poster="${f("out/" + o.poster)}" controls playsinline preload="none" style="aspect-ratio:${o.orient === "v" ? "9/16" : "16/9"}"></video></div>`;
  };
  const v = job.outputs.filter((o) => o.orient === "v"), h = job.outputs.filter((o) => o.orient === "h");
  const faces = FACES.map((x) => `<div class="card"><div class="hd"><b>${esc(x.label)}</b><span></span><a class="chip" href="${f("faces/" + x.id + ".png")}" download="表情-${esc(x.label)}.png">下载</a></div><img class="zoom" src="${f("faces/" + x.id + ".png")}" alt="${esc(x.label)}" width="1024" height="1024" loading="lazy"></div>`).join("");
  return `<div class="bar" style="margin-top:0"><a class="btn btn-accent" href="${f("all.zip")}" download="${esc(zipName(id, job))}">全部打包下载（${FACES.length} 张表情${job.cover?.files?.length ? `、${job.cover.files.length} 张封面` : ""}、${job.outputs.length} 个片尾视频）</a></div>
${v.length ? `<h2 style="margin-top:28px;font-size:20px">竖版</h2><div class="g4">${v.map(vcard).join("")}</div>` : ""}
${h.length ? `<h2 style="margin-top:28px;font-size:20px">横版</h2><div class="g3">${h.map(vcard).join("")}</div>` : ""}
<h2 style="margin-top:28px;font-size:20px">表情 <span class="muted small" style="font-weight:400">点图放大</span></h2><div class="g4">${faces}</div>`;
}

export function sharePage(id, job) {
  const ready = job.stage === "done" && job.outputs.length;
  const body = `<section><div class="wrap">
  <h1 style="font-size:clamp(28px,3.4vw,42px)">封面和<em>片尾</em></h1>
  <p class="muted" style="margin:10px 0 24px">用点开就关注生成。<a href="/">我也做一个</a> · <a href="/j/${id}" id="editLink" hidden>改一改重新生成</a></p>
  ${ready ? resultBlock(id, job) : `<p class="status"><span class="spin"></span>还在生成，过一会儿刷新这个页面。</p>`}
</div></section>`;
  return layout({
    title: "封面和片尾成片 · 点开就关注", desc: "点开就关注生成的 YouTube 风格封面表情和各平台引导关注片尾视频，可单独下载或全部打包下载。", path: `/s/${id}`, nav: "", body,
    script: `<script>try{if(localStorage.getItem("ec-${id}"))document.getElementById("editLink").hidden=false}catch(e){}</script>`,
  });
}

export function notFoundPage() {
  return layout({ title: "找不到这个页面 · 点开就关注", desc: `这个链接已过期或不存在。点开就关注会按时删除照片和成片：原照片生成完表情就删，表情和封面保留 ${config.faceDays} 天，片尾视频保留 ${config.retainDays} 天。`, path: "/404", nav: "", body: `<section><div class="wrap"><h1 style="font-size:36px">链接已过期</h1><p class="lead">表情保留 ${config.faceDays} 天，片尾视频保留 ${config.retainDays} 天，到期自动删除。<a href="/">重新做一个</a></p></div></section>` });
}
