// SQLite：任务、每日用量。用 Node 自带的 node:sqlite，不需要编译原生模块
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";

fs.mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(config.dataDir, "endcard.db"));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,              -- 创建者凭证：只有拿着它才能重新出片
  ip TEXT,
  created_at INTEGER NOT NULL,
  stage TEXT NOT NULL,              -- faces | faces_failed | ready | rendering | done | render_failed
  error TEXT,
  faces TEXT NOT NULL DEFAULT '[]', -- 已生成的表情 id 列表
  progress TEXT,                    -- 渲染进度文字
  renders INTEGER NOT NULL DEFAULT 0,
  settings TEXT,                    -- 上次出片用的平台设置
  outputs TEXT NOT NULL DEFAULT '[]',
  cover TEXT                        -- 最近一次做的封面：标题、表情、文件列表
);
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, ip TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, ip));
`);

const today = () => new Date().toISOString().slice(0, 10);
export function quota(ip) {
  const d = today();
  const mine = db.prepare("SELECT n FROM usage WHERE day=? AND ip=?").get(d, ip)?.n ?? 0;
  const all = db.prepare("SELECT COALESCE(SUM(n),0) AS n FROM usage WHERE day=?").get(d).n;
  return { mine, all, ok: mine < config.perIpDaily && all < config.globalDaily, ipLeft: Math.max(0, config.perIpDaily - mine), allLeft: Math.max(0, config.globalDaily - all) };
}
export function useQuota(ip) {
  db.prepare("INSERT INTO usage(day,ip,n) VALUES(?,?,1) ON CONFLICT(day,ip) DO UPDATE SET n=n+1").run(today(), ip);
}
export function refundQuota(ip) {
  db.prepare("UPDATE usage SET n=MAX(0,n-1) WHERE day=? AND ip=?").run(today(), ip);
}

// 老库补列
if (!db.prepare("PRAGMA table_info(jobs)").all().some((c) => c.name === "cover")) db.exec("ALTER TABLE jobs ADD COLUMN cover TEXT");

const J = (r) => r && { ...r, faces: JSON.parse(r.faces), outputs: JSON.parse(r.outputs), settings: r.settings ? JSON.parse(r.settings) : null, cover: r.cover ? JSON.parse(r.cover) : null };
export const jobs = {
  get: (id) => J(db.prepare("SELECT * FROM jobs WHERE id=?").get(id)),
  create: (id, token, ip) => db.prepare("INSERT INTO jobs(id,token,ip,created_at,stage) VALUES(?,?,?,?,'faces')").run(id, token, ip, Date.now()),
  set(id, fields) {
    const keys = Object.keys(fields);
    const vals = keys.map((k) => (typeof fields[k] === "object" && fields[k] !== null ? JSON.stringify(fields[k]) : fields[k]));
    db.prepare(`UPDATE jobs SET ${keys.map((k) => k + "=?").join(",")} WHERE id=?`).run(...vals, id);
  },
  withVideos: () => db.prepare("SELECT id FROM jobs WHERE outputs != '[]'").all().map((r) => r.id),
  old: (before) => db.prepare("SELECT id FROM jobs WHERE created_at < ?").all(before).map((r) => r.id),
  remove: (id) => db.prepare("DELETE FROM jobs WHERE id=?").run(id),
};
