import { SECTIONS, COURSE } from './form.js';
import { clean, norm, hash } from './text.js';

const LABELS = [], HEADS = [], DROPS = [];
const label = (sec, [id, pre, len, h, short, hints], course) => ({ sec, id: course ? 'c:' + id : id, pre, len, h, short: !!short, hints, course: course ? id : undefined });
for (const s of SECTIONS) {
  for (const [len, h] of s.heads) HEADS.push({ sec: s.id, len, h });
  for (const [len, h] of s.drop) DROPS.push({ sec: s.id, len, h });
  for (const m of s.m) LABELS.push(label(s.id, m));
}
for (const c of COURSE) LABELS.push(label('course', c, true));
LABELS.sort((a, b) => b.len - a.len);
const same = (L, n) => n.length === L.len && hash(n) === L.h;
const ONLY = Object.fromEntries(SECTIONS.map(s => [s.id, s.types]));
export const QUESTIONS_BY_TYPE = t => SECTIONS.filter(s => s.types === 'both' || s.types === t).flatMap(s => s.q.map(q => q[0]));

// pdf.js の文字のかたまり → 行。行は欄の区切り（広いすき間）で parts に分かれる
export function toLines(items, page, W, H) {
  const its = items.filter(i => i.str && i.str.trim()).map(i => {
    const h = Math.hypot(i.transform[2], i.transform[3]) || i.height || 10;
    return { s: clean(i.str), x: i.transform[4], y: H - i.transform[5], w: i.width, h };
  }).filter(i => i.s.trim());
  its.sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const i of its) {
    let r = null;
    for (let k = rows.length - 1; k >= 0 && k > rows.length - 6; k--) if (Math.abs(rows[k].y - i.y) < Math.min(rows[k].h, i.h) * 0.45) { r = rows[k]; break; }
    if (r) { r.it.push(i); r.h = Math.max(r.h, i.h); } else rows.push({ y: i.y, h: i.h, it: [i] });
  }
  return rows.map(r => {
    r.it.sort((a, b) => a.x - b.x);
    const parts = []; let cur = null;
    for (const i of r.it) {
      const lead = /^\s/.test(i.s), g = cur ? i.x - cur.end : 0;
      if (cur && g < r.h * 0.6) {
        if (g > r.h * 0.3 || lead || cur.sp) cur.text += ' ';
        cur.text += i.s.trim(); cur.end = Math.max(cur.end, i.x + i.w);
      } else { cur = { text: i.s.trim(), x: i.x, end: i.x + i.w }; parts.push(cur); }
      cur.sp = /\s$/.test(i.s);
    }
    return { page, y: r.y / H * 100, h: r.h / H * 100, parts: parts.map(p => ({ text: p.text, x: p.x / W * 100, end: p.end / W * 100 })) };
  });
}

const latin = c => /[A-Za-z0-9,.;:'")\]]/.test(c);
function assemble(ps, right) {
  let out = '', prev = null;
  for (const p of ps) {
    if (!prev) out = p.text;
    else if (p.row === prev.row) out += '　' + p.text;
    else {
      const wrapped = prev.end >= right - 7 && !/^[・\-*●○■①-⑳]|^\d+[.)）]/.test(p.text);
      out += wrapped ? (latin(prev.text.slice(-1)) && /[A-Za-z0-9(]/.test(p.text[0]) ? ' ' : '') + p.text : '\n' + p.text;
    }
    prev = p;
  }
  return out.trim();
}

export function parseReport(lines) {
  lines = lines.filter(l => l.parts.length && !(l.y > 88 || l.y < 5) || !/^[-\s]*\d+(\s*[\/／]\s*\d+)?[-\s]*$/.test(l.parts.map(p => p.text).join(' ')));
  lines.forEach((l, i) => { l.i = i; l.n = norm(l.parts.map(p => p.text).join('')); });
  const full = lines.map(l => l.n).join('');
  const xs = lines.filter(l => l.n.length > 8).map(l => l.parts[0].x).sort((a, b) => a - b);
  const left = xs.length ? xs[Math.floor(xs.length * 0.1)] : 6;
  const ends = lines.map(l => l.parts[l.parts.length - 1].end).sort((a, b) => a - b);
  const right = ends.length ? ends[Math.floor(ends.length * 0.95)] : 94;

  const blocks = []; let sec = 'head', cur = null, course = 0; const seen = new Set(); let headsFound = 0;
  const loose = [], hint12 = { I: 0, II: 0 }; let titled = '';
  const add = (p, r) => { const q = { text: p.text.trim(), x: p.x, end: p.end, row: r }; if (!q.text) return; (cur ? cur.ps : loose).push(q); };
  // 部分の先頭 n 文字（正規化後）を取り除く
  const cut = (text, n) => { let i = 0, c = 0; while (i < text.length && c < n) { i++; c = norm(text.slice(0, i)).length; } return text.slice(i); };

  // lines[i] の部分 k から、長さ len・指紋 h の文を読み取る。途中の右の欄にある答えは extra に取り分ける
  // 右の欄の境目は分からないので、ありえる位置を順に試し、指紋が合ったものを採る
  function take(i, k, L, baseX) {
    const cuts = [Infinity, baseX + 12];
    for (let a = i, c = 0; a < lines.length && c < 9; a++, c++) for (const p of lines[a].parts) if (p.x > baseX + 12) cuts.push(p.x - 0.01);
    for (const X of [...new Set(cuts)].slice(0, 14)) {
      let t = '', raw = ''; const extra = []; let a = i, b = k, first = true, miss = 0;
      scan: for (; a < lines.length; a++, b = 0) {
        let used = false;
        for (; b < lines[a].parts.length; b++) {
          const p = lines[a].parts[b];
          if (!first && p.x >= X) { extra.push([p, lines[a].i]); continue; }
          first = false; used = true; const n = norm(p.text);
          if (t.length + n.length >= L.len) {
            const need = L.len - t.length; if (hash(t + n.slice(0, need)) !== L.h) break scan;
            const r = cut(p.text, need); raw += p.text.slice(0, p.text.length - r.length);
            return { ok: true, i: a, k: r.trim() ? b : b + 1, rest: r.trim() ? { text: r.trim(), x: p.x + (p.end - p.x) * 0.5, end: p.end } : null, extra, raw };
          }
          t += n; raw += p.text + (/[A-Za-z,.]$/.test(p.text) ? ' ' : '');
        }
        if (!used && ++miss > 8) break;
      }
    }
    return { ok: false };
  }
  // 読み取った所の残り（同じ行に続く答え）を、答えとして残す
  const settle = r => { if (r.rest) lines[r.i].parts[r.k] = r.rest; return r; };

  function tryLabel(i, k) {
    const p = lines[i].parts[k]; if (!p || p.x > left + 5) return null;
    const n = norm(p.text); if (!n) return null;
    const near = [];
    for (const L of LABELS) {
      if (L.sec !== sec && (L.short || L.sec === 'cost' || L.course)) continue;
      if (!L.course && seen.has(L.sec + L.id)) continue;
      if (!n.startsWith(L.pre) && !L.pre.startsWith(n)) continue;
      if (n.length < L.len && n.length < 6 && lines[i].parts.length === 1) continue;
      if (L.short && n.length > L.len) { const r = cut(p.text, L.len); if (L.course === 'no' ? !/^[\s　]*[\d０-９]/.test(r) : !/^[\s　:：]/.test(r)) continue; }
      const r = take(i, k, L, p.x);
      if (r.ok) return { L, r: settle(r) };
      if (L.len > 16 && n.length > 12 && n.startsWith(L.pre) && /[。?い)]$/.test(n)) near.push(L);
    }
    // 言い回しが少し違う設問: 出だしが同じ候補が 1 つだけなら、その行を設問として扱う
    if (near.length === 1) return { L: near[0], r: { i, k: k + 1, extra: [], raw: p.text } };
    if (sec === 'cost' && /^(その他|other)\(/.test(n)) return { L: { sec: 'cost', id: 'f_etc', hints: [] }, r: { i, k: 0, extra: [], raw: '' }, keep: true };
    return null;
  }
  function skipHint(L, i, k, baseX) {
    const extra = [];
    for (const [len, h] of L.hints || []) {
      const H = { len, h }; let a = i, b = k; const ex = [];
      while (a < lines.length && b >= lines[a].parts.length && a < i + 2) { a++; b = 0; }
      if (a >= lines.length) break;
      let r = take(a, b, H, baseX);
      // 答えの欄が設問と同じ行にあるときは、先に答えとして取り分けてから次の行の例文を見る
      if (!r.ok) {
        while (b < lines[a].parts.length && lines[a].parts[b].x > baseX + 12) { ex.push([lines[a].parts[b], lines[a].i]); b++; }
        if (ex.length && b >= lines[a].parts.length && a + 1 < lines.length) r = take(a + 1, 0, H, baseX);
      }
      if (r.ok) { settle(r); extra.push(...ex, ...r.extra); i = r.i; k = r.k; }
    }
    return { i, k, extra };
  }

  let i = 0, k = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (k >= l.parts.length) { i++; k = 0; continue; }
    if (k === 0) {
      const bare = l.n.replace(/\(semester.{0,6}\)$/, ''), h = HEADS.find(h => same(h, l.n) || same(h, bare));
      if (h) { sec = h.sec; cur = null; headsFound++; if (ONLY[sec] !== 'both') hint12[ONLY[sec]]++; i++; continue; }
      const m1 = /^(?:留学報告書|studyabroadreport)[(]?(ii|i|1|2|$)/.exec(l.n);
      if (m1 && sec === 'head' && !cur) { titled ||= m1[1] === 'ii' || m1[1] === '2' ? 'II' : m1[1] ? 'I' : ''; i++; continue; }
      if (DROPS.some(d => d.sec === sec && same(d, l.n))) { i++; continue; }
      if (l.n === '以上' && i > lines.length - 4) { i++; continue; }
      const m = tryLabel(i, 0);
      if (m) {
        const baseX = l.parts[0] ? l.parts[0].x : left;
        const { L } = m;
        if (L.sec !== sec) sec = L.sec;
        if (L.course) {
          if (L.course === 'no' || (L.course === 'name' && seen.has('cn' + course))) course++;
          if (!course) course = 1;
          if (L.course === 'name') seen.add('cn' + course);
        } else seen.add(L.sec + L.id);
        cur = { L, ps: [], course, raw: m.r.raw }; blocks.push(cur);
        if (m.keep) { l.parts.forEach(p => add(p, l.i)); i++; continue; }
        for (const [p, r] of m.r.extra) add(p, r);
        const h2 = skipHint(L, m.r.i, m.r.k, baseX);
        for (const [p, r] of h2.extra) add(p, r);
        i = h2.i; k = h2.k; continue;
      }
    }
    if (sec !== 'head' || cur) add(l.parts[k], l.i); // 表より前の注意書きは答えではない
    k++;
  }

  const ans = {}, courses = {}, unsure = [], text = {};
  for (const b of blocks) {
    let t = assemble(b.ps, right);
    if (b.L.course) { const c = courses[b.course] ||= {}; if (b.L.course !== 'no') c[b.L.course] = t; continue; }
    if (b.L.id === 'c_field') t = t.replace(/[\s　]*履修科目数[\s　]*合計/, '（合計').replace(/（合計([\s　]*)(\d*)[\s　]*科目$/, (_, a, n) => n ? `（合計${n}科目）` : '');
    // 例文より先に答えを書いた報告書では、例文が答えの後ろに残るので取り除く
    for (const [len, h] of b.L.hints || []) {
      const n = norm(t);
      for (let at = 0; at + len <= n.length; at++) if ((at === 0 || '(非i'.includes(n[at])) && hash(n.slice(at, at + len)) === h) {
        const rest = cut(t, at), head = t.slice(0, t.length - rest.length); t = (head.trim() + '\n' + cut(rest, len).trim()).trim(); break;
      }
    }
    if (b.L.id === 'c_field') t = t.replace(/[\s　]*Number of registered courses[\s　]*Total:[\s　]*(\d*).*$/i, (_, n) => n ? `（合計${n}科目）` : '');
    if (/^(はい[\s　]*・[\s　]*いいえ|yes[\s　・\/]*no)$/i.test(t)) { t = ''; unsure.push(b.L.id); }
    if (b.raw) text[b.L.id] ||= b.raw.trim();
    ans[b.L.id] = ans[b.L.id] ? ans[b.L.id] + '\n' + t : t;
  }
  if (ans.f_etc) ans.f_etc = ans.f_etc.split('\n').filter(s => !/^(その他|other)[\s　]*[(（][\s　]*[)）]$/i.test(s)).join('\n');
  const list = Object.values(courses).filter(c => c.name || c.note);
  const type = hint12.I !== hint12.II ? (hint12.I > hint12.II ? 'I' : 'II') : titled;
  const per = norm(ans.period || '').replace(/[年月]/g, m => m === '年' ? '/' : '');
  const d = [...per.matchAll(/(?<!\d)(20\d\d|[12]\d)[\/.\-](\d{1,2})/g)].map(m => [+m[1] < 100 ? 2000 + +m[1] : +m[1], +m[2]]);
  if (!d.length) for (const m of per.matchAll(/(?<!\d)(\d{1,2})\/(20\d\d)/g)) d.push([+m[2], +m[1]]);
  const year = d[0] ? (d[0][1] < 4 ? d[0][0] - 1 : d[0][0]) : null;
  return {
    type, ans, text, unsure, courses: list, loose: assemble(loose, right), year,
    period: d.length ? d.slice(0, 2).map(x => x.join('/')).join('〜') : (ans.period || ''),
    found: new Set(blocks.filter(b => !b.L.course).map(b => b.L.id)).size, heads: headsFound, chars: full.length,
  };
}
