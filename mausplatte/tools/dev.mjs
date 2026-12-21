// Paints the scene in Node, without a browser, for looking at it: node dev.mjs out.png season minute [x y w h scale]
import { promises as fs } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const crcT = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
export const png = (px, w, h, s = 1) => {
  const raw = Buffer.alloc((w * s * 3 + 1) * h * s);
  for (let y = 0, o = 0; y < h * s; y++) { raw[o++] = 0; for (let x = 0; x < w * s; x++) { const c = px[((y / s) | 0) * w + ((x / s) | 0)]; raw[o++] = c & 255; raw[o++] = (c >> 8) & 255; raw[o++] = (c >> 16) & 255; } }
  const ch = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w * s, 0); hd.writeUInt32BE(h * s, 4); hd[8] = 8; hd[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch("IHDR", hd), ch("IDAT", zlib.deflateSync(raw, { level: 6 })), ch("IEND", Buffer.alloc(0))]);
};
export const readMap = async () => (await import("../js/scene/data.js")).decode(new Uint8Array(zlib.gunzipSync(await fs.readFile(path.join(ROOT, "assets/zermatt.bin.gz")))));
