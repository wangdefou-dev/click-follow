// SEO / GEO 自查：node scripts/seo-audit.mjs [网址]，默认 http://127.0.0.1:4390
// 首页要能收录、信息齐全；工作台、成片页、404 必须不收录
const base = (process.argv[2] || "http://127.0.0.1:4390").replace(/\/$/, "");
const problems = [], ok = [];
const check = (cond, msg) => (cond ? ok : problems).push(msg);
const get = async (p, opt) => { const r = await fetch(base + p, opt); return { r, text: await r.text() }; };
const attr = (html, re) => (html.match(re) || [])[1];
const text = (s) => s.replace(/<[^>]+>/g, "").trim();

async function page(p, { index }) {
  const { r, text: html } = await get(p);
  const title = text(attr(html, /<title>([\s\S]*?)<\/title>/) || "");
  const desc = attr(html, /<meta name="description" content="([^"]*)"/) || "";
  const robots = attr(html, /<meta name="robots" content="([^"]*)"/) || "";
  const header = r.headers.get("x-robots-tag") || "";
  check(title.length > 0, `${p} 有 title`);
  check(desc.length >= 40 && desc.length <= 120, `${p} description ${desc.length} 字（要 40–120）`);
  check(/<link rel="canonical" href="https?:\/\/[^"]+"/.test(html), `${p} 有 canonical`);
  check((html.match(/<h1[\s>]/g) || []).length === 1, `${p} 只有一个 h1`);
  for (const img of html.match(/<img\b[^>]*>/g) || []) check(/\balt="[^"]+"/.test(img) && /\bwidth="\d+"/.test(img) && /\bheight="\d+"/.test(img), `${p} 图片带 alt 和宽高：${img.slice(0, 80)}`);
  if (index) {
    check(r.status === 200, `${p} 返回 200`);
    check(/^index/.test(robots) && !/noindex/.test(header), `${p} 允许收录（meta: ${robots}；header: ${header || "无"}）`);
    for (const k of ["og:title", "og:description", "og:image", "og:url", "og:site_name"]) check(html.includes(`property="${k}"`), `${p} 有 ${k}`);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } });
    check(ld.every(Boolean), `${p} 结构化数据都能解析`);
    const types = ld.filter(Boolean).map((d) => d["@type"]);
    for (const t of ["WebSite", "WebApplication", "FAQPage", "BreadcrumbList"]) check(types.includes(t), `${p} 结构化数据有 ${t}`);
    const faq = ld.find((d) => d?.["@type"] === "FAQPage");
    check(faq && faq.mainEntity.every((q) => html.includes(q.name.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]))), `${p} FAQ 结构化数据的问题都在页面上`);
  } else {
    check(/noindex/.test(robots) && /noindex/.test(header), `${p} 不收录（meta 和 header 都是 noindex）`);
  }
  return title;
}

const titles = [await page("/", { index: true }), await page("/j/0000000000000000", { index: false }), await page("/s/0000000000000000", { index: false })];
check(new Set(titles.filter((t, i) => i === 0 || t !== titles[0])).size >= 1 && titles[0] !== titles[1], "首页 title 和其他页面不重复");

const robots = (await get("/robots.txt")).text;
check(/Sitemap: https?:\/\/\S+\/sitemap\.xml/.test(robots), "robots.txt 写了 Sitemap");
for (const bot of ["GPTBot", "ClaudeBot", "PerplexityBot", "Baiduspider", "Bytespider", "Google-Extended"]) check(robots.includes(`User-agent: ${bot}`), `robots.txt 放行 ${bot}`);
check(/Disallow: \/j\//.test(robots) && /Disallow: \/files\//.test(robots), "robots.txt 挡住工作台和用户文件");
check(!/^Disallow: \/$/m.test(robots), "robots.txt 没有整站屏蔽");

const sm = (await get("/sitemap.xml")).text;
check(/<loc>https?:\/\/[^<]+\/<\/loc>/.test(sm) && /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(sm), "sitemap.xml 有首页和 lastmod");

for (const f of ["/llms.txt", "/llms-full.txt"]) { const { r, text: t } = await get(f); check(r.ok && t.startsWith("# ") && t.length > 300, `${f} 有内容（${t.length} 字）`); check(!/noindex/.test(r.headers.get("x-robots-tag") || ""), `${f} 允许收录`); }

for (const f of ["/favicon.ico", "/favicon.svg", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/site.webmanifest", "/og.png"]) check((await fetch(base + f)).ok, `${f} 能打开`);
const og = Buffer.from(await (await fetch(base + "/og.png")).arrayBuffer());
check(og.readUInt32BE(16) === 1200 && og.readUInt32BE(20) === 630, `分享图 1200×630（实际 ${og.readUInt32BE(16)}×${og.readUInt32BE(20)}）`);

console.log(`通过 ${ok.length} 项`);
if (problems.length) { console.log(`有 ${problems.length} 个问题：`); problems.forEach((p) => console.log("  ✗ " + p)); process.exit(1); }
console.log("全部通过");
