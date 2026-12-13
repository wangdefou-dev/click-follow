// SEO / GEO：常见问题、结构化数据、robots、sitemap、llms.txt。内容都从配置和数据生成，改了平台、版式、次数会自动跟着变
import fs from "node:fs";
import path from "node:path";
import { ROOT, config } from "./config.js";
import { FACES, PLATFORMS } from "./platforms.js";
import { RATIOS, TEMPLATES, TITLE_MAX } from "./cover.js";

export const SITE_NAME = "点开就关注";
export const SLOGAN = "封面让人点开，片尾让人关注";
export const REPO = "https://github.com/wangdefou-dev/click-follow";
export const AUTHOR_URL = "https://wangdefou.com";
export const X_URL = "https://x.com/wangdefou";
export const SUMMARY = `上传一张本人照片，生成 ${FACES.length} 种 YouTube 风格表情包；每期输入标题，出${TEMPLATES.length === 6 ? "六" : TEMPLATES.length}种版式、${RATIOS.length === 3 ? "三" : RATIOS.length}个尺寸的视频封面；再一次做好${PLATFORMS.map((p) => p.label).join("、")}的引导关注片尾视频。免费使用，MIT 开源。`;

// 首页能被收录的路径；其他（工作台、成片页、用户文件、接口）一律不收录
export const INDEXABLE = /^\/(|robots\.txt|sitemap\.xml|llms\.txt|llms-full\.txt|og\.png|favicon\.(ico|svg)|apple-touch-icon\.png|icon-(192|512)\.png|site\.webmanifest)$/;

// 页面内容最后修改时间：取页面和数据文件里最新的那个
export const LASTMOD = new Date(Math.max(...["server/pages.js", "server/seo.js", "server/platforms.js", "server/cover.js"]
  .map((f) => fs.statSync(path.join(ROOT, f)).mtimeMs))).toISOString().slice(0, 10);

const cn = (n) => ["零", "一", "两", "三", "四", "五", "六", "七", "八", "九", "十"][n] ?? String(n);
const actionsOf = (p) => [p.btn, ...p.actions.map((a) => a.text)].join("、");

export function faqs() {
  const quota = config.perIpTotal > 0 ? `线上版每个 IP 可以免费生成 ${config.perIpTotal} 次表情` : `线上版每个 IP 每天可以免费生成 ${config.perIpDaily} 次表情`;
  const dark = TEMPLATES.filter((t) => t.tone === "dark").map((t) => t.label).join("、");
  const light = TEMPLATES.filter((t) => t.tone === "light").map((t) => t.label).join("、");
  return [
    { q: "要花钱吗？", a: `${quota}。做封面不调生图接口，不占次数；每组表情可以出 ${config.rendersPerJob} 次片尾。${config.contactName ? `想多试几次，可以联系${config.contactName}。` : ""}代码以 MIT 许可开源，也可以用自己的 OpenAI 密钥部署一套。` },
    { q: "用什么照片效果最好？", a: "本人的正脸半身照，脸清楚、光线均匀就行，背景不用处理。照片只用来生成表情，生成完就删除。" },
    { q: "会生成哪些表情？", a: `${FACES.map((f) => f.label).join("、")}，一共 ${FACES.length} 种，外加一张头像。表情是 YouTube 封面常用的夸张神态，做封面和片尾都用这一组。` },
    { q: "封面有哪些版式和尺寸？", a: `深色${cn(TEMPLATES.filter((t) => t.tone === "dark").length)}种：${dark}；亮色${cn(TEMPLATES.filter((t) => t.tone === "light").length)}种：${light}，亮色版式会自动抠出人像。每种出 ${RATIOS.map((r) => `${r.label}（${r.use}）`).join("、")}三个尺寸。标题 ${TITLE_MAX} 字以内，可以指定标红的词和小标签。` },
    { q: "片尾支持哪些平台？", a: `${PLATFORMS.map((p) => `${p.label}（${p.orient === "v" ? "竖版" : "横版"}，引导${actionsOf(p)}）`).join("；")}。每条 5 到 7 秒，带点击音效，填好各平台账号名一次全部做好。` },
    { q: "能用我自己的声音念片尾吗？", a: "可以。填上自己的 Fish Audio 密钥，再传一段 10 到 60 秒只有你说话的录音，会临时克隆你的声音念片尾，另出一份有口播版，念完就删除克隆的声音。不填就只出带音效的无口播版。" },
    { q: "照片和成片会保存多久？", a: `原照片在表情生成完就删除。表情和封面保留 ${config.faceDays} 天，期间每期视频都能回来做封面；片尾视频保留 ${config.retainDays} 天。所有内容都能一键打包下载。` },
    { q: "可以自己部署吗？", a: `可以。源码在 GitHub（${REPO}），有 Docker 就能跑，需要一个 OpenAI API 密钥生成表情。平台文案、封面版式都能自己改。` },
  ];
}

export function homeJsonLd() {
  const url = config.siteUrl + "/";
  const author = { "@type": "Person", "@id": AUTHOR_URL + "/#person", name: "得否", url: AUTHOR_URL, sameAs: [X_URL, "https://github.com/wangdefou-dev"] };
  return [
    { "@context": "https://schema.org", "@type": "WebSite", "@id": url + "#website", name: SITE_NAME, alternateName: ["片尾工坊", "Click Follow"], url, inLanguage: "zh-CN", description: SLOGAN, publisher: author },
    {
      "@context": "https://schema.org", "@type": "WebApplication", "@id": url + "#app", name: SITE_NAME, alternateName: "Click Follow", url,
      description: SUMMARY, applicationCategory: "MultimediaApplication", operatingSystem: "Web", inLanguage: "zh-CN", isAccessibleForFree: true,
      image: config.siteUrl + "/og.png", screenshot: config.siteUrl + "/og.png",
      offers: { "@type": "Offer", price: "0", priceCurrency: "CNY" },
      featureList: [`${FACES.length} 种 YouTube 风格表情包`, `${TEMPLATES.length} 种封面版式 × ${RATIOS.map((r) => r.label).join(" / ")}`, `${PLATFORMS.map((p) => p.label).join("、")}引导关注片尾`, "可选克隆自己的声音念片尾", "表情、封面、片尾一键打包下载"],
      author, license: "https://opensource.org/licenses/MIT", isBasedOn: REPO,
    },
    { "@context": "https://schema.org", "@type": "SoftwareSourceCode", name: SITE_NAME, codeRepository: REPO, programmingLanguage: "JavaScript", license: "https://opensource.org/licenses/MIT", author },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs().map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: SITE_NAME, item: url }] },
  ];
}

// 国内外搜索引擎和 AI 爬虫都放行首页；用户的工作台、成片、文件不让抓
const BOTS = ["Googlebot", "Bingbot", "Baiduspider", "YisouSpider", "Sogou web spider", "360Spider", "Bytespider", "PetalBot", "Applebot", "Applebot-Extended",
  "Google-Extended", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "anthropic-ai", "PerplexityBot", "Perplexity-User",
  "meta-externalagent", "Amazonbot", "DuckAssistBot", "MistralAI-User", "cohere-ai", "CCBot"];
const RULES = "Allow: /\nDisallow: /j/\nDisallow: /s/\nDisallow: /files/\nDisallow: /api/\n";
export const robotsTxt = () => `# ${SITE_NAME} ${config.siteUrl}/\n# 欢迎搜索引擎和 AI 助手收录首页；用户的工作台、成片和文件不公开\n\n${BOTS.map((b) => `User-agent: ${b}`).join("\n")}\n${RULES}\nUser-agent: *\n${RULES}\nSitemap: ${config.siteUrl}/sitemap.xml\n`;

export const sitemapXml = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${config.siteUrl}/</loc><lastmod>${LASTMOD}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
</urlset>
`;

export const llmsTxt = () => `# ${SITE_NAME}

> ${SLOGAN}。${SUMMARY}

## 页面

- [首页](${config.siteUrl}/): 上传照片开始生成，有表情、封面、片尾的示例和常见问题

## 资料

- [完整说明](${config.siteUrl}/llms-full.txt): 功能、表情、封面版式和尺寸、各平台片尾、使用限制、常见问题
- [GitHub 源码](${REPO}): MIT 许可，Docker 一键部署

## 作者

- [得否](${AUTHOR_URL}): 做 AI 工具和内容，X 账号 [@wangdefou](${X_URL})
`;

export function llmsFullTxt() {
  return `# ${SITE_NAME}

> ${SLOGAN}。

网址：${config.siteUrl}/
源码：${REPO}（MIT 许可）
作者：得否（${AUTHOR_URL}）
更新：${LASTMOD}

${SUMMARY}

## 怎么用

1. 出表情包：上传一张本人正脸半身照，一两分钟生成 ${FACES.length} 种表情和一张头像。
2. 做封面：每期视频回来输入标题，选标红的词、小标签和一个表情，几秒出全部版式和尺寸。不占生成次数。
3. 做片尾：填各平台账号名和简介，每个平台选一个表情，一次渲染所有平台的引导关注片尾。
4. 下载：每个文件都能单独下载，也能把表情、封面、片尾视频打成一个压缩包，压缩包用账号名命名。

## 表情

${FACES.map((f) => `- ${f.label}`).join("\n")}
- 头像（用在片尾的账号卡片上）

## 封面版式

${TEMPLATES.map((t) => `- ${t.label}（${t.tone === "dark" ? "深色" : "亮色"}）：${t.tip}`).join("\n")}

亮色版式用本地 MODNet 模型自动抠出人像。标题 ${TITLE_MAX} 字以内，可以指定标红的词和小标签。

## 封面尺寸

${RATIOS.map((r) => `- ${r.label}（${r.W}×${r.H}）：${r.use}`).join("\n")}

## 片尾平台

${PLATFORMS.map((p) => `- ${p.label}：${p.orient === "v" ? "竖版 1080×1920" : "横版 1920×1080"}，引导${actionsOf(p)}`).join("\n")}

每条 5 到 7 秒，带点击音效。可选用自己的 Fish Audio 密钥和一段录音克隆声音念片尾，用完即删。

## 常见问题

${faqs().map(({ q, a }) => `### ${q}\n\n${a}`).join("\n\n")}
`;
}
