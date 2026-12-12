// 片尾的 HyperFrames 合成页：一个平台一页。版式改这里
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export const ICONS = {
  heart: '<path d="M32 54 C10 40 6 28 6 20 a13 13 0 0 1 26 -4 a13 13 0 0 1 26 4 c0 8 -4 20 -26 34z"/>',
  star: '<path d="M32 5 l8.2 17 18.8 2.6 -13.7 13.1 3.4 18.6 L32 47.3 15.3 56.3 18.7 37.7 5 24.6 23.8 22z"/>',
  share: '<path d="M36 8 l22 20 -22 20 v-12 c-14 0 -24 4 -30 16 c2 -18 12 -30 30 -32z"/>',
  thumb: '<path d="M8 28 h10 v28 h-10z M22 56 V28 l12 -20 c4 0 7 3 6 8 l-3 10 h15 c4 0 7 4 6 8 l-5 18 c-1 3 -3 4 -6 4z"/>',
  coin: '<path fill-rule="evenodd" d="M32 6 a26 26 0 1 0 0.01 0z M32 15 a17 17 0 1 0 0.01 0z"/><rect x="28" y="22" width="8" height="20" rx="3"/>',
  bell: '<path d="M32 6 c-11 0 -18 8 -18 19 v12 l-6 9 v3 h48 v-3 l-6 -9 v-12 c0 -11 -7 -19 -18 -19z M25 52 a7 7 0 0 0 14 0z"/>',
  repost: '<path d="M14 10 l-10 11 h7 v19 c0 5 3 8 8 8 h17 v-7 h-16 c-1 0 -2 -1 -2 -2 v-18 h7z M50 54 l10 -11 h-7 v-19 c0 -5 -3 -8 -8 -8 h-17 v7 h16 c1 0 2 1 2 2 v18 h-7z"/>',
  bookmark: '<path d="M16 6 h32 c2 0 4 2 4 4 v48 l-20 -13 l-20 13 v-48 c0 -2 2 -4 4 -4z"/>',
};

const HAND_SHAPE =
  '<rect x="22" y="1" width="13" height="48" rx="6.5"/><rect x="34" y="26" width="11" height="28" rx="5.5"/>' +
  '<rect x="44" y="30" width="10" height="26" rx="5"/><rect x="53" y="35" width="9" height="22" rx="4.5"/>' +
  '<rect x="22" y="40" width="40" height="40" rx="13"/><rect x="8" y="40" width="13" height="30" rx="6.5" transform="rotate(-38 14 55)"/>';
const HAND = `<svg viewBox="0 0 66 82" width="110" height="137"><g fill="#17140f" stroke="#17140f" stroke-width="7" stroke-linejoin="round">${HAND_SHAPE}</g><g fill="#ffffff">${HAND_SHAPE}</g></svg>`;

const V = {
  W: 1080, H: 1920, you: "left:40px;top:1010px;width:1000px",
  kicker: "left:0;width:1080px;text-align:center;top:250px;font-size:52px",
  head: "left:0;width:1080px;text-align:center;top:330px;font-size:132px",
  card: "left:110px;top:560px;width:860px;height:230px;padding:0 34px;gap:26px", cardInner: 860 - 68 - 26 * 2,
  avatar: 150, nm: 54, ds: 30, btn: [178, 82, 38],
  acts: "left:0;width:1080px;top:840px;justify-content:center", act: [96, 40, 46], tip: [847, 675],
};
const H = {
  W: 1920, H: 1080, you: "left:960px;top:120px;width:1080px",
  kicker: "left:150px;top:200px;font-size:54px", head: "left:150px;top:276px;font-size:150px",
  card: "left:150px;top:520px;width:960px;height:260px;padding:0 40px;gap:30px", cardInner: 960 - 80 - 30 * 2,
  avatar: 170, nm: 64, ds: 34, btn: [206, 94, 44],
  acts: "left:150px;top:830px;", act: [104, 42, 48], tip: [967, 650],
};

// 估算文字宽度（中文按 1 个字号，英文数字按 0.58），名字太长就缩小字号
const textWidth = (s, size) => [...s].reduce((w, c) => w + (/[⺀-￿]/.test(c) ? 1 : 0.58) * size, 0);
const fit = (s, size, max) => Math.max(Math.round(size * 0.55), Math.min(size, Math.floor(size * max / Math.max(1, textWidth(s, size)))));

export const CSS = (W, H) => `
@font-face { font-family:"Noto"; src:url("assets/noto.ttf") format("truetype"); font-weight:100 900; }
:root { --bg:#171415; --cream:#f3eee6; --paper:#f6f3ee; --ink:#17140f; --muted:#6b645b; --red:#b4321f; --hot:#e0452e; --dim:#2b2627; }
* { margin:0; padding:0; box-sizing:border-box; }
html,body { width:${W}px; height:${H}px; overflow:hidden; background:var(--bg); }
#root { position:relative; width:${W}px; height:${H}px; overflow:hidden; background:var(--bg); font-family:"Noto", sans-serif; color:var(--cream); }
.abs { position:absolute; }
#you { position:absolute; opacity:0; transform-origin:50% 100%;
  /* 生图模型不支持透明背景时是纯色方图，左右和上边渐隐，免得露出方框 */
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 6%,#000 94%,transparent 100%),linear-gradient(to bottom,transparent 0,#000 6%);
  -webkit-mask-composite:source-in; mask-image:linear-gradient(to right,transparent 0,#000 6%,#000 94%,transparent 100%),linear-gradient(to bottom,transparent 0,#000 6%);
  mask-composite:intersect; }
#kicker { font-weight:600; color:#b9b1a6; opacity:0; white-space:nowrap; }
#head { font-weight:900; line-height:1.1; letter-spacing:-0.01em; opacity:0; white-space:nowrap; }
#head em { font-style:normal; color:var(--hot); }
#card { background:var(--paper); color:var(--ink); border-radius:44px; box-shadow:0 30px 80px rgba(0,0,0,0.45); opacity:0; display:flex; align-items:center; }
#avatar { border-radius:50%; object-fit:cover; flex:none; }
.who { flex:1; min-width:0; }
.nm { font-weight:900; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ds { color:var(--muted); font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:6px; }
#btn { position:relative; flex:none; border-radius:999px; display:flex; align-items:center; justify-content:center; font-weight:800; white-space:nowrap; }
#btn .a, #btn .b { position:absolute; inset:0; border-radius:999px; display:flex; align-items:center; justify-content:center; gap:8px; }
#btn .a { background:var(--red); color:#fff; }
#btn .b { background:#e7e1d8; color:var(--muted); opacity:0; }
#ripple { position:absolute; border-radius:50%; background:rgba(255,255,255,0.9); opacity:0; pointer-events:none; }
#hand { position:absolute; width:110px; height:137px; opacity:0; z-index:20; transform-origin:43% 2%; filter:drop-shadow(0 10px 18px rgba(0,0,0,0.45)); }
.spark { position:absolute; width:16px; height:16px; border-radius:50%; background:var(--hot); opacity:0; }
#acts { display:flex; gap:28px; }
.act { display:flex; align-items:center; gap:18px; background:var(--dim); border-radius:999px; opacity:0; white-space:nowrap; font-weight:700; color:#cfc7bc; }
.act .ic { border-radius:50%; background:#3a3435; display:flex; align-items:center; justify-content:center; flex:none; }
.act svg { fill:#cfc7bc; }
`;

/**
 * p：平台预设；o：{ name, desc, total, tap, acts:[秒], voice:{start,duration}|null, sfxDur:{文件名:秒} }
 * 返回 index.html 文本，和渲染需要的音频轨（sfx）
 */
export function composition(p, o) {
  const L = p.orient === "v" ? V : H;
  const [bw, bh, bf] = L.btn;
  const [aw, af, apad] = L.act;
  const tap = o.tap;
  const nmSize = fit(o.name, L.nm, L.cardInner - L.avatar - bw);
  const dsSize = fit(o.desc, L.ds, L.cardInner - L.avatar - bw);

  const actsHtml = p.actions.map((a, i) =>
    `<div class="act" id="act${i}" style="font-size:${af}px;padding:12px ${apad}px 12px 12px">` +
    `<div class="ic" id="ic${i}" style="width:${aw}px;height:${aw}px"><svg width="${Math.round(aw * 0.52)}" height="${Math.round(aw * 0.52)}" viewBox="0 0 64 64">${ICONS[a.icon]}</svg></div>` +
    `<span>${esc(a.text)}</span></div>`).join("");
  const sparks = Array.from({ length: 10 }, (_, i) => `<div class="spark" id="sp${i}"></div>`).join("");

  const sfx = [{ id: "whoosh", file: "whoosh.wav", t: 0, vol: 0.5 }, { id: "click", file: "click.wav", t: tap, vol: 0.9 }];
  const jsActs = p.actions.map((_, i) => {
    const t = o.acts[i];
    sfx.push({ id: `pop${i}`, file: "pop.wav", t, vol: 0.55 });
    return `
  tl.to("#act${i}", {opacity:1, x:0, duration:0.4, ease:"power3.out"}, ${0.75 + i * 0.1});
  tl.to("#ic${i}", {backgroundColor:"#e0452e", duration:0.12}, ${t});
  tl.to("#ic${i} svg", {fill:"#ffffff", duration:0.12}, ${t});
  tl.to("#act${i}", {color:"#f3eee6", backgroundColor:"#3b2421", duration:0.2}, ${t});
  tl.to("#ic${i}", {scale:1.28, duration:0.14, ease:"power2.out", yoyo:true, repeat:1}, ${t});`;
  }).join("");
  const sp = Array.from({ length: 10 }, (_, i) => {
    const a = i * 0.6283;
    return `
  tl.fromTo("#sp${i}", {x:0, y:0, opacity:1, scale:1}, {x:${Math.round(120 * Math.cos(a))}, y:${Math.round(90 * Math.sin(a))}, opacity:0, scale:0.4, duration:0.55, ease:"power2.out", immediateRender:false}, ${(tap + 0.02).toFixed(3)});`;
  }).join("");

  let audio = o.voice ? `  <audio id="vo" class="clip" src="assets/vo.wav" data-start="${o.voice.start}" data-duration="${o.voice.duration.toFixed(3)}" data-track-index="10" data-volume="1"></audio>\n` : "";
  sfx.forEach((s, i) => {
    audio += `  <audio id="sfx-${s.id}" class="clip" src="assets/${s.file}" data-start="${s.t.toFixed(3)}" data-duration="${(o.sfxDur[s.file] - 0.02).toFixed(2)}" data-track-index="${11 + i}" data-volume="${s.vol}"></audio>\n`;
  });

  const yx = p.orient === "v" ? "y:220" : "x:160";
  const headStyle = L.head + (p.headSize && p.orient === "v" ? `;font-size:${p.headSize}px` : "");
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${L.W}, height=${L.H}" />
<title>片尾 · ${esc(p.label)}</title>
<script src="assets/gsap.min.js"></script>
<style>${CSS(L.W, L.H)}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${o.total}" data-width="${L.W}" data-height="${L.H}">
  <img id="you" src="assets/you.png" alt="" style="${L.you}">
  <div class="abs" id="kicker" style="${L.kicker}">${esc(p.kicker)}</div>
  <div class="abs" id="head" style="${headStyle}">${p.head}</div>
  <div class="abs" id="card" style="${L.card}">
    <img id="avatar" src="assets/avatar.png" alt="" style="width:${L.avatar}px;height:${L.avatar}px">
    <div class="who"><div class="nm" style="font-size:${nmSize}px">${esc(o.name)}</div><div class="ds" style="font-size:${dsSize}px">${esc(o.desc)}</div></div>
    <div id="btn" style="width:${bw}px;height:${bh}px;font-size:${bf}px">
      <div class="a" id="btnA">+ ${esc(p.btn)}</div>
      <div class="b" id="btnB">✓ ${esc(p.done)}</div>
      <div id="ripple" style="left:${bw / 2 - 60}px;top:${bh / 2 - 60}px;width:120px;height:120px"></div>
      <div class="abs" style="left:${bw / 2 - 8}px;top:${bh / 2 - 8}px">${sparks}</div>
    </div>
  </div>
  <div id="hand" style="left:${L.tip[0] - 47}px;top:${L.tip[1] - 2}px">${HAND}</div>
  <div class="abs" id="acts" style="${L.acts}">${actsHtml}</div>
__AUDIO__</div>
<script>
  const tl = gsap.timeline({paused:true});
  tl.fromTo("#you", {opacity:0, ${yx}, scale:0.96}, {opacity:1, ${yx.split(":")[0]}:0, scale:1, duration:0.7, ease:"power3.out"}, 0);
  tl.fromTo("#kicker", {opacity:0, y:24}, {opacity:1, y:0, duration:0.45, ease:"power3.out"}, 0.12);
  tl.fromTo("#head", {opacity:0, y:40}, {opacity:1, y:0, duration:0.5, ease:"power3.out"}, 0.25);
  tl.fromTo("#card", {opacity:0, y:40, scale:0.9}, {opacity:1, y:0, scale:1, duration:0.55, ease:"back.out(1.6)"}, 0.5);
  gsap.set(".act", {x:-30});${jsActs}
  tl.fromTo("#hand", {opacity:0, x:170, y:260, rotation:-8}, {opacity:1, x:0, y:0, rotation:0, duration:0.5, ease:"power3.out", immediateRender:false}, ${(tap - 0.6).toFixed(2)});
  tl.to("#hand", {scale:0.86, y:6, duration:0.08, ease:"power2.in"}, ${(tap - 0.08).toFixed(2)});
  tl.to("#hand", {scale:1, y:0, duration:0.2, ease:"power2.out"}, ${(tap + 0.02).toFixed(2)});
  tl.to("#hand", {opacity:0, x:150, y:240, duration:0.4, ease:"power2.in"}, ${(tap + 0.55).toFixed(2)});
  tl.to("#btn", {scale:0.88, duration:0.08, ease:"power2.in"}, ${(tap - 0.06).toFixed(3)});
  tl.to("#btn", {scale:1, duration:0.35, ease:"back.out(3)"}, ${(tap + 0.02).toFixed(3)});
  tl.fromTo("#ripple", {opacity:0.85, scale:0.2}, {opacity:0, scale:2.2, duration:0.5, ease:"power2.out", immediateRender:false}, ${tap.toFixed(3)});
  tl.to("#btnA", {opacity:0, duration:0.12}, ${(tap + 0.04).toFixed(3)});
  tl.to("#btnB", {opacity:1, duration:0.12}, ${(tap + 0.04).toFixed(3)});${sp}
  tl.to("#you", {scale:1.03, duration:0.18, ease:"power2.out", yoyo:true, repeat:1}, ${tap.toFixed(3)});
  tl.to({}, {duration:0.01}, ${(o.total - 0.01).toFixed(2)});
  window.__timelines = window.__timelines || {};
  window.__timelines["main"] = tl;
</script>
</body>
</html>
`.replace("__AUDIO__", audio);
}
