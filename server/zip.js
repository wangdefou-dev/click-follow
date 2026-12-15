// 极简 zip 写入：只存储不压缩（视频和图片本来就压不动）
// 兼容性：每个文件夹单独写一条目录条目（有的解压/预览工具只认目录条目，否则会把文件平铺在一起）；
// 文件名同时标 UTF-8（0x0800）并带 Info-ZIP Unicode 路径扩展（0x7075），老 unzip、Windows 解压中文名都不乱码
import fs from "node:fs";
import fsp from "node:fs/promises";
import zlib from "node:zlib";

const dos = (d) => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
});

// 0x7075：版本 1 + 文件名头的 CRC32 + UTF-8 文件名
function unicodeExtra(name) {
  const x = Buffer.alloc(9 + name.length);
  x.writeUInt16LE(0x7075, 0); x.writeUInt16LE(5 + name.length, 2); x.writeUInt8(1, 4);
  x.writeUInt32LE(zlib.crc32(name) >>> 0, 5); name.copy(x, 9);
  return x;
}

/** entries: [{ name: "表情/指向你.png", path: 绝对路径 }]，写到 out */
export async function zipStore(entries, out) {
  // 先列出所有上级文件夹，每个文件夹在它的第一个文件前写一条目录条目
  const items = [], seen = new Set();
  for (const e of entries) {
    const parts = e.name.split("/");
    for (let i = 1; i < parts.length; i++) {
      const d = parts.slice(0, i).join("/") + "/";
      if (!seen.has(d)) { seen.add(d); items.push({ name: d, dir: true }); }
    }
    items.push(e);
  }
  const fh = await fsp.open(out, "w");
  const cd = [];
  let off = 0;
  try {
    for (const e of items) {
      const st = e.dir ? { size: 0, mtime: new Date() } : await fsp.stat(e.path);
      let crc = 0;
      if (!e.dir) for await (const ch of fs.createReadStream(e.path)) crc = zlib.crc32(ch, crc);
      const name = Buffer.from(e.name, "utf8"), extra = unicodeExtra(name), { time, date } = dos(st.mtime);
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
      h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc >>> 0, 14);
      h.writeUInt32LE(st.size, 18); h.writeUInt32LE(st.size, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(extra.length, 28);
      await fh.write(Buffer.concat([h, name, extra]));
      if (!e.dir) for await (const ch of fs.createReadStream(e.path)) await fh.write(ch);
      cd.push({ name, extra, dir: !!e.dir, crc: crc >>> 0, size: st.size, time, date, off });
      off += 30 + name.length + extra.length + st.size;
    }
    const parts = cd.map((x) => {
      const c = Buffer.alloc(46);
      // 制作方标 Unix（高字节 3），外部属性带权限位；目录再加 DOS 目录位 0x10
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x031e, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
      c.writeUInt16LE(x.time, 12); c.writeUInt16LE(x.date, 14); c.writeUInt32LE(x.crc, 16);
      c.writeUInt32LE(x.size, 20); c.writeUInt32LE(x.size, 24); c.writeUInt16LE(x.name.length, 28); c.writeUInt16LE(x.extra.length, 30);
      c.writeUInt32LE(((x.dir ? 0o40755 : 0o100644) * 0x10000 + (x.dir ? 0x10 : 0)) >>> 0, 38);
      c.writeUInt32LE(x.off, 42);
      return Buffer.concat([c, x.name, x.extra]);
    });
    const dir = Buffer.concat(parts), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cd.length, 8); end.writeUInt16LE(cd.length, 10);
    end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(off, 16);
    await fh.write(Buffer.concat([dir, end]));
  } finally {
    await fh.close();
  }
}
