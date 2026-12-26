// 文字の表記ゆれをそろえる部品と、短い指紋（元の文章には戻せない数字）を作る部品
// Mac で作った PDF は「⼤」「⻄」のような部首の文字で入っていることがあるので、ふつうの漢字に直す
const RAD = { '⺟':'母','⺠':'民','⺩':'王','⺬':'示','⺭':'礻','⺯':'糸','⺼':'月','⻁':'虎','⻄':'西','⻅':'見','⻆':'角','⻌':'辶','⻑':'長','⻒':'長','⻘':'青','⻝':'食','⻞':'食','⻤':'鬼','⻨':'麦','⻩':'黄','⻫':'斉','⻭':'歯','⻯':'竜','⻲':'亀','⼾':'戸','⺨':'犭','⺣':'灬','⺡':'氵' };
export const clean = s => s
  .replace(/[\u2E80-\u2EFF]/g, c => RAD[c] || c)
  .replace(/[\u2F00-\u2FDF]/g, c => c.normalize('NFKC'))
  .replace(/\u309B/g, '\u3099').replace(/\u309C/g, '\u309A')
  .normalize('NFC').replace(/[\u0000-\u0008\u000B-\u001F\u00AD\u200B-\u200F\u2028-\u202E\uFEFF]/g, '');
export const norm = s => clean(s).normalize('NFKC').replace(/\s+/g, '').toLowerCase()
  .replace(/[‐‑‒–—―−]/g, '-').replace(/[〈《≪]/g, '<').replace(/[〉》≫]/g, '>').replace(/[,，]/g, '、').replace(/[･•]/g, '・').replace(/[’‘`]/g, "'").replace(/[“”]/g, '"');
export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}
