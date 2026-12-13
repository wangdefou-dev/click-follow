// 极简 zip 写入：只存储不压缩（视频和图片本来就压不动），文件名标 UTF-8，Windows 解压中文名不乱码
import fs from "node:fs";
import fsp from "node:fs/promises";
import zlib from "node:zlib";

const dos = (d) => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
});

/** entries: [{ name: "表情/指向你.png", path: 绝对路径 }]，写到 out */
export async function zipStore(entries, out) {
  const fh = await fsp.open(out, "w");
  const cd = [];
  let off = 0;
  try {
    for (const e of entries) {
      const st = await fsp.stat(e.path);
      let crc = 0;
      for await (const ch of fs.createReadStream(e.path)) crc = zlib.crc32(ch, crc);
      const name = Buffer.from(e.name, "utf8"), { time, date } = dos(st.mtime);
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8);
      h.writeUInt16LE(time, 10); h.writeUInt16LE(date, 12); h.writeUInt32LE(crc >>> 0, 14);
      h.writeUInt32LE(st.size, 18); h.writeUInt32LE(st.size, 22); h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
      await fh.write(Buffer.concat([h, name]));
      for await (const ch of fs.createReadStream(e.path)) await fh.write(ch);
      cd.push({ name, crc: crc >>> 0, size: st.size, time, date, off });
      off += 30 + name.length + st.size;
    }
    const parts = cd.map((x) => {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10);
      c.writeUInt16LE(x.time, 12); c.writeUInt16LE(x.date, 14); c.writeUInt32LE(x.crc, 16);
      c.writeUInt32LE(x.size, 20); c.writeUInt32LE(x.size, 24); c.writeUInt16LE(x.name.length, 28);
      c.writeUInt32LE(x.off, 42);
      return Buffer.concat([c, x.name]);
    });
    const dir = Buffer.concat(parts), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cd.length, 8); end.writeUInt16LE(cd.length, 10);
    end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(off, 16);
    await fh.write(Buffer.concat([dir, end]));
  } finally {
    await fh.close();
  }
}
