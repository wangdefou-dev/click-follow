// 下载思源黑体（Noto Sans SC，SIL OFL 1.1）可变字重版到 assets/fonts/，渲染时按片尾用到的字做子集
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const dst = new URL("../assets/fonts/NotoSansSC.ttf", import.meta.url);
if (existsSync(dst)) { console.log("字体已存在"); process.exit(0); }
mkdirSync(new URL("../assets/fonts/", import.meta.url), { recursive: true });
const url = "https://github.com/google/fonts/raw/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf";
console.log("下载字体", url);
const r = await fetch(url);
if (!r.ok) throw new Error("字体下载失败 " + r.status);
writeFileSync(dst, Buffer.from(await r.arrayBuffer()));
console.log("完成");
