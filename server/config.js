// 所有配置都从环境变量读，见 .env.example
import path from "node:path";
const env = (k, d) => (process.env[k] ?? "").trim() || d;
const num = (k, d) => Number(env(k, String(d)));
export const ROOT = path.resolve(import.meta.dirname, "..");
export const config = {
  port: num("PORT", 4390),
  host: env("HOST", "127.0.0.1"),
  siteUrl: env("SITE_URL", "http://127.0.0.1:4390"),
  dataDir: path.resolve(ROOT, env("DATA_DIR", "data")),
  openaiKey: env("OPENAI_API_KEY", ""),
  openaiBase: env("OPENAI_BASE_URL", "https://api.openai.com/v1"),
  imageModel: env("OPENAI_IMAGE_MODEL", "gpt-image-2"),
  imageQuality: env("OPENAI_IMAGE_QUALITY", "medium"),
  // 本地调试：不调 OpenAI，直接拿这个目录里的 png 当生成结果（文件名用表情 id，比如 point.png）
  mockDir: env("MOCK_IMAGES_DIR", ""),
  perIpDaily: num("PER_IP_DAILY", 2), // 每个 IP 每天能生成几次表情
  perIpTotal: num("PER_IP_TOTAL", 0), // 每个 IP 总共能免费生成几次（不按天重置）；填了就代替 PER_IP_DAILY，0 表示不用
  contactName: env("CONTACT_NAME", ""), // 次数用完后提示「联系 XX」，留空就不提示
  contactUrl: env("CONTACT_URL", ""),
  // 不受次数限制的 IP（自己测试用），逗号分隔
  freeIps: env("QUOTA_FREE_IPS", "").split(",").map((s) => s.trim()).filter(Boolean),
  globalDaily: num("GLOBAL_DAILY", 30), // 全站每天最多生成几次表情（控制生图费用）
  rendersPerJob: num("RENDERS_PER_JOB", 5), // 每组表情最多重新出几次片尾
  retainDays: num("RETAIN_DAYS", 7), // 片尾视频保留几天
  faceDays: num("FACE_RETAIN_DAYS", 30), // 表情保留几天（期间随时回来做封面）
  maxUploadMb: num("MAX_UPLOAD_MB", 10),
  turnstileSite: env("TURNSTILE_SITE_KEY", ""),
  turnstileSecret: env("TURNSTILE_SECRET_KEY", ""),
  // 取访客 IP 用哪个请求头（反代设置的那个）；留空就直接用连接地址。走 Cloudflare 橙色云时改成 cf-connecting-ip
  ipHeader: env("IP_HEADER", "x-real-ip").toLowerCase(),
  renderConcurrency: num("RENDER_CONCURRENCY", 1),
  fishModel: env("FISH_TTS_MODEL", "s2.1-pro"),
};
