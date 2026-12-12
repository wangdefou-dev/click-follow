// 生成分享图和图标：node scripts/brand/shoot.mjs <puppeteer-core 路径> <Chrome 路径>
const [pp, chrome] = process.argv.slice(2);
const { default: puppeteer } = await import(pp);
const dir = new URL(".", import.meta.url).pathname, pub = new URL("../../public/", import.meta.url).pathname;
const b = await puppeteer.launch({ executablePath: chrome, headless: "new" });
const p = await b.newPage();
await p.setViewport({ width: 1200, height: 630 });
await p.goto("file://" + dir + "og.html"); await p.screenshot({ path: pub + "og.png" });
await p.setViewport({ width: 512, height: 512 });
await p.goto("file://" + dir + "icon.html"); await p.screenshot({ path: dir + "icon-512.png", omitBackground: true });
await b.close();
