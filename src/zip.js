// zip を開かずに入れられるようにする読み取り部と、1つのzipにまとめる書き出し部。すべてこの画面の中で動く
export async function unzip(blob) {
  const size = blob.size, tail = new Uint8Array(await blob.slice(Math.max(0, size - 66000)).arrayBuffer());
  let e = tail.length - 22; while (e >= 0 && !(tail[e] === 0x50 && tail[e + 1] === 0x4b && tail[e + 2] === 5 && tail[e + 3] === 6)) e--;
  if (e < 0) throw new Error('zipとして読めませんでした');
  const tv = new DataView(tail.buffer); let n = tv.getUint16(e + 10, true), cs = tv.getUint32(e + 12, true), co = tv.getUint32(e + 16, true);
  if (n === 0xffff || cs === 0xffffffff || co === 0xffffffff) {
    const l = e - 20; if (l < 0 || tv.getUint32(l, true) !== 0x07064b50) throw new Error('zipとして読めませんでした');
    const at = Number(tv.getBigUint64(l + 8, true)), z = new DataView(await blob.slice(at, at + 56).arrayBuffer());
    n = Number(z.getBigUint64(32, true)); cs = Number(z.getBigUint64(40, true)); co = Number(z.getBigUint64(48, true));
  }
  const cd = new Uint8Array(await blob.slice(co, co + cs).arrayBuffer()), v = new DataView(cd.buffer), out = [];
  for (let p = 0, i = 0; i < n && p + 46 <= cd.length; i++) {
    const flag = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const crc = v.getUint32(p + 16, true); let csz = v.getUint32(p + 20, true), usz = v.getUint32(p + 24, true), off = v.getUint32(p + 42, true); const nb = cd.subarray(p + 46, p + 46 + nl);
    for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl;) {
      const id = v.getUint16(x, true), len = v.getUint16(x + 2, true); let y = x + 4;
      if (id === 1) { const g = () => { const r = Number(v.getBigUint64(y, true)); y += 8; return r; }; if (usz === 0xffffffff) usz = g(); if (csz === 0xffffffff) csz = g(); if (off === 0xffffffff) off = g(); }
      x += 4 + len;
    }
    let name; try { name = new TextDecoder('utf-8', { fatal: true }).decode(nb); } catch { name = new TextDecoder('shift_jis').decode(nb); }
    p += 46 + nl + xl + cl;
    if (/\/$/.test(name) || /(^|\/)(__MACOSX\/|\._)/.test(name) || !/\.(pdf|zip)$/i.test(name)) continue;
    // 圧縮されたままの中身。まとめ直すときは、ほどかずにそのまま写す
    const raw = async () => {
      if (flag & 1) throw new Error('パスワード付きのzipです');
      if (method !== 0 && method !== 8) throw new Error('この圧縮方式のzipには対応していません');
      const h = new DataView(await blob.slice(off, off + 30).arrayBuffer());
      if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error('zipが途中で切れています');
      const s = off + 30 + h.getUint16(26, true) + h.getUint16(28, true); if (s + csz > size) throw new Error('zipが途中で切れています');
      return { method, crc, csz, usz, data: blob.slice(s, s + csz) };
    };
    out.push({ path: name, raw, id: usz + ':' + crc, blob: async () => {
      const r = await raw(); if (r.method === 0) return r.data;
      return new Response(r.data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    } });
  }
  return out;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export function crc32(u8) { let c = -1; for (let i = 0; i < u8.length; i++) c = TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

// files: [{ path, raw() }] → 1つのzip（Blob）。中身はもとのファイルを指すだけなので、大きくてもメモリをほとんど使わない
export async function zipAll(files, tick) {
  const parts = [], dir = []; let at = 0; const D = 0x21 | (46 << 9); // 日付は 2026-01-01 に固定
  if (files.length > 65000) throw new Error('ファイルが多すぎて1つにまとめられません');
  for (const [i, f] of files.entries()) {
    const r = await f.raw(), name = new TextEncoder().encode(f.path);
    const head = (sig, central) => {
      const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const w2 = x => { b.setUint16(p, x, true); p += 2; }, w4 = x => { b.setUint32(p, x, true); p += 4; };
      w4(sig); if (central) w2(20); w2(20); w2(0x800); w2(r.method); w2(0); w2(D); w4(r.crc); w4(r.csz); w4(r.usz); w2(name.length); w2(0);
      if (central) { w2(0); w2(0); w2(0); w4(0); w4(at); } return b.buffer;
    };
    parts.push(head(0x04034b50, false), name, r.data); dir.push(head(0x02014b50, true), name); at += 30 + name.length + r.csz;
    if (at > 0xfffffff0) throw new Error('4GBを超えるので1つにまとめられません。年度を分けてお試しください');
    if (tick && i % 20 === 0) await tick(i);
  }
  const cd = new Blob(dir), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cd.size, true); e.setUint32(16, at, true);
  return new Blob([...parts, cd, e.buffer], { type: 'application/zip' });
}
