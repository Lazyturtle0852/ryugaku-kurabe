import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { toLines, parseReport } from './parse.js';
globalThis.pdfjsWorker = worker; // 別ファイルの部品を読みに行かず、この中だけで動かす
class CMaps { async fetch({ name }) { const b = (globalThis.__CMAPS || {})[name]; if (!b) throw new Error('cmap ' + name); const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return { cMapData: a, isCompressed: true }; } }
export async function readPdf(buf) {
  const task = pdfjs.getDocument({ data: new Uint8Array(buf), CMapReaderFactory: CMaps, cMapUrl: 'x/', cMapPacked: true, useWorkerFetch: false, disableFontFace: true, isEvalSupported: false, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise, lines = []; let raw = '';
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), c = await page.getTextContent();
      // 回転や余白の原点ずれを吸収するため、表示上の座標に直す
      const items = c.items.filter(i => i.str !== undefined).map(i => { const t = pdfjs.Util.transform(v.transform, i.transform); return { ...i, transform: [t[0], t[1], t[2], t[3], t[4], v.height - t[5]] }; });
      raw += items.map(i => i.str).join(''); lines.push(...toLines(items, n, v.width, v.height)); page.cleanup();
    }
    const r = parseReport(lines); r.pages = doc.numPages;
    const bad = (raw.match(/[\uFFFD\uE000-\uF8FF\u0000-\u0008]/g) || []).length;
    r.status = r.chars < 80 ? 'image' : bad > raw.length * 0.1 ? 'garbled' : r.found < 6 ? 'noform' : 'ok';
    return r;
  } finally { await task.destroy(); }
}
