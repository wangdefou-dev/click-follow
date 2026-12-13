// 下载人像抠图模型 MODNet（Apache-2.0，ONNX 版来自 Hugging Face Xenova/modnet）到 models/
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const dst = new URL("../models/modnet.onnx", import.meta.url);
const SHA = "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9";
if (existsSync(dst)) { console.log("抠图模型已存在"); process.exit(0); }
mkdirSync(new URL("../models/", import.meta.url), { recursive: true });
const url = "https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx";
console.log("下载抠图模型", url);
const r = await fetch(url);
if (!r.ok) throw new Error("模型下载失败 " + r.status);
const buf = Buffer.from(await r.arrayBuffer());
if (createHash("sha256").update(buf).digest("hex") !== SHA) throw new Error("模型校验不通过");
writeFileSync(dst, buf);
console.log("完成");
