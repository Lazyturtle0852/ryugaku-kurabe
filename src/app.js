import { SECTIONS } from './form.js';
import { QUESTIONS_BY_TYPE } from './parse.js';
import { norm } from './text.js';
import { locate, facultyOf, yearIn, tidyPath } from './places.js';
import { unzip, zipAll, crc32 } from './zip.js';
import { readPdf } from './pdf.js';

const S = { files: new Map(), more: {}, note: '', reports: [], bad: [], dup: 0, off: new Set(), closed: new Set(), view: 'compare', sec: 'home', q: '', year: '', word: '', cur: null, hit: '', blank: false, load: null };
const app = document.getElementById('app');
const h = (tag, a = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else if (v !== undefined && v !== false) e.setAttribute(k, v);
  for (const c of kids.flat(9)) if (c !== null && c !== undefined && c !== false) e.append(c); return e;
};
const ALLQ = SECTIONS.flatMap(s => s.q.map(q => ({ sec: s, id: q[0], short: q[1] })));
// 設問の文章はアプリに入っていないので、読み込んだ報告書に書いてあるものを見出しに使う
const titleOf = (id, short) => { const t = S.reports.map(r => r.text[id]).filter(Boolean); return t.find(x => /[ぁ-ん一-龠]/.test(x)) || t[0] || short; };
const ROMAN = { I: 'Ⅰ', II: 'Ⅱ', '': '?' };
const REG = ['アジア', 'オセアニア', '北アメリカ', '中央・南アメリカ', 'ヨーロッパ・中東', 'アフリカ', '地域不明'];

// ---- 読み込み（この画面の中だけ。送信も保存もしない） ----
async function collect(files) {
  const out = [];
  const open = async (path, blob, depth) => {
    if (depth > 4) return;
    for (const x of await unzip(blob)) {
      const p = path + '/' + x.path.normalize('NFC');
      if (/\.pdf$/i.test(p)) out.push({ ...x, path: p });
      else try { await open(p, await x.blob(), depth + 1); } catch (e) { S.bad.push({ path: p, why: e.message }); } // zipの中のzip
    }
  };
  for (const { path, file } of files) {
    const p = path.normalize('NFC'); if (/(^|\/)(\._|\.DS_Store|__MACOSX\/)/.test(p)) continue;
    if (/\.pdf$/i.test(p)) out.push({ path: p, blob: async () => file });
    else if (/\.zip$/i.test(p)) { try { await open(p, file, 0); } catch (e) { S.bad.push({ path: p, why: e.message }); } }
  }
  return out;
}
async function add(files) {
  if (S.load) return;
  S.load = { n: 0, all: 0 }; draw();
  const list = await collect(files); S.load.all = list.length; draw();
  const seen = new Set(S.reports.map(r => r.key)); let last = Date.now();
  for (const f of list) {
    try {
      const buf = await (await f.blob()).arrayBuffer(), u8 = new Uint8Array(buf);
      const crc = crc32(u8), id = u8.length + ':' + crc;
      const old = S.files.get(id);
      if (old) { // まったく同じファイル。年度の分かる置き場所のほうを残す
        if (!yearIn(old.path) && yearIn(f.path)) { for (const r of S.reports) if (r.path === old.path && r.id === id) { r.path = f.path; r.year = yearIn(f.path); } old.path = f.path; }
        S.dup++; S.load.n++; continue;
      }
      S.files.set(id, { path: f.path, raw: f.raw || (async () => ({ method: 0, crc, csz: u8size(id), usz: u8size(id), data: await f.blob() })) });
      const r = await readPdf(buf);
      const why = { image: '文字が入っていないPDFです（画像だけのスキャンなど）', garbled: '文字が壊れた形で入っています', noform: '留学報告書の様式ではなさそうです' }[r.status];
      if (why) S.bad.push({ path: f.path, why, blob: f.blob });
      else {
        const loc = locate(f.path, r.ans.dest), want = QUESTIONS_BY_TYPE(r.type).filter(q => q !== 'c_list' && q !== 'f_etc');
        const rep = { ...r, id, path: f.path, blob: f.blob, univ: loc.univ, leaves: loc.paths, faculty: facultyOf(f.path, r.ans.faculty), year: yearIn(f.path) || r.year, miss: want.filter(q => r.ans[q] === undefined), want: want.length };
        rep.key = r.type + '|' + norm(JSON.stringify([r.ans, r.courses]));
        if (seen.has(rep.key)) S.dup++; else { seen.add(rep.key); S.reports.push(rep); }
      }
    } catch (e) { S.bad.push({ path: f.path, why: e && e.name === 'PasswordException' ? 'パスワード付きのPDFです' : 'PDFを開けませんでした', blob: f.blob }); }
    S.load.n++;
    if (Date.now() - last > 60) { drawLoad(); await new Promise(r => setTimeout(r)); last = Date.now(); }
  }
  S.reports.sort((a, b) => a.univ.localeCompare(b.univ, 'ja') || (b.year || 0) - (a.year || 0) || a.type.localeCompare(b.type));
  S.note = '';
  S.load = null; S.empty = !S.reports.length && !S.bad.length; draw();
}
const u8size = id => +id.split(':')[0];
const fromInput = e => { const fs = [...e.target.files].map(f => ({ path: f.webkitRelativePath || f.name, file: f })); e.target.value = ''; add(fs); };
async function walkHandle(hd, base, out) {
  if (hd.kind === 'file') out.push({ path: base + hd.name, file: await hd.getFile() });
  else for await (const c of hd.values()) await walkHandle(c, base + hd.name + '/', out);
}
async function walkEntry(en, base, out) {
  if (en.isFile) out.push({ path: base + en.name, file: await new Promise((y, n) => en.file(y, n)) });
  else { const rd = en.createReader(); for (;;) { const l = await new Promise((y, n) => rd.readEntries(y, n)); if (!l.length) break; for (const c of l) await walkEntry(c, base + en.name + '/', out); } }
}
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', async e => {
  e.preventDefault(); document.body.classList.remove('over');
  const its = [...e.dataTransfer.items].filter(i => i.kind === 'file'), plain = [...e.dataTransfer.files].map(f => ({ path: f.name, file: f }));
  const hs = its.map(i => i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : null), es = its.map(i => i.webkitGetAsEntry ? i.webkitGetAsEntry() : null);
  const out = [];
  try { for (let i = 0; i < its.length; i++) { const hd = await hs[i]; if (hd) await walkHandle(hd, '', out); else if (es[i]) await walkEntry(es[i], '', out); } } catch { out.length = 0; }
  add(out.length ? out : plain);
});

// 入れたPDFを、年度ごとのフォルダに分けた1つのzipにして保存する
async function saveOne() {
  if (S.load) return;
  const used = new Set(), list = [...S.files.values()].map(f => {
    const p = tidyPath(f.path); let q = p, n = 2; while (used.has(q.toLowerCase())) q = p.replace(/(\.pdf)$/i, ` (${n++})$1`);
    used.add(q.toLowerCase()); return { path: q, raw: f.raw };
  }).sort((a, b) => a.path < b.path ? -1 : 1);
  try {
    const z = await zipAll(list), a = h('a', { href: URL.createObjectURL(z), download: '留学報告書まとめ.zip' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 600000);
    S.note = `${list.length}本を「留学報告書まとめ.zip」にまとめました。次からは、このzipだけを入れれば同じように読めます。`;
  } catch (e) { S.note = 'まとめられませんでした。' + e.message; }
  draw();
}

// ---- 選択 ----
const leafKey = p => p.join('/');
const picked = () => S.reports.filter(r => r.leaves.some(p => !S.off.has(leafKey(p))) && (!S.year || String(r.year) === S.year));
function tree() {
  const root = { kids: new Map(), rs: new Set(), leaves: new Set() };
  for (const r of S.reports) for (const p of r.leaves) {
    let n = root; n.rs.add(r); n.leaves.add(leafKey(p));
    for (const s of p) { if (!n.kids.has(s)) n.kids.set(s, { name: s, kids: new Map(), rs: new Set(), leaves: new Set() }); n = n.kids.get(s); n.rs.add(r); n.leaves.add(leafKey(p)); }
  }
  return root;
}
function treeView(n, path, all) {
  const ks = [...n.kids.values()].sort((a, b) => path ? b.rs.size - a.rs.size : REG.indexOf(a.name) - REG.indexOf(b.name));
  return h('ul', path ? {} : { className: 'tree' }, ks.map(k => {
    const key = path + '/' + k.name, on = [...k.leaves].filter(l => !S.off.has(l)).length, shut = S.closed.has(key), has = k.kids.size > 0;
    const box = h('input', { type: 'checkbox', checked: on === k.leaves.size, 'aria-label': k.name + 'を含める', onchange: e => { for (const l of k.leaves) e.target.checked ? S.off.delete(l) : S.off.add(l); draw(); } });
    box.indeterminate = on > 0 && on < k.leaves.size;
    return h('li', {}, h('div', { className: 'node' },
      h('button', { className: 'car' + (has ? '' : ' no'), 'aria-label': shut ? k.name + 'を開く' : k.name + 'を閉じる', 'aria-expanded': has ? String(!shut) : undefined, onclick: () => { shut ? S.closed.delete(key) : S.closed.add(key); draw(); } }, shut ? '▸' : '▾'),
      box, h('button', { className: 'nm', title: 'ここだけを選ぶ', onclick: () => { S.off = new Set([...all].filter(l => !k.leaves.has(l))); draw(); } }, k.name), h('span', { className: 'n' }, k.rs.size + '本')),
      has && !shut ? treeView(k, key, all) : null);
  }));
}

// ---- 表示 ----
const hl = t => {
  if (!S.word.trim()) return [t];
  const w = S.word.trim().toLowerCase(), low = t.toLowerCase(), out = []; let i = 0, j;
  if (low.length !== t.length) return [t];
  while ((j = low.indexOf(w, i)) >= 0) { out.push(t.slice(i, j), h('mark', {}, t.slice(j, j + w.length))); i = j + w.length; } out.push(t.slice(i)); return out;
};
const badge = t => h('span', { className: 'badge ' + t }, ROMAN[t]);
const meta = r => [r.faculty, r.period].filter(Boolean).join('　');
const openPdf = async r => { const w = window.open('', '_blank'); const u = URL.createObjectURL(new Blob([await (await r.blob()).arrayBuffer()], { type: 'application/pdf' })); if (w) w.location = u; else location.href = u; };
const courseText = c => [c.name, c.teacher, c.hours, c.style, c.note].filter(Boolean).join(' ');
const has = (r, id) => id === 'c_list' ? r.courses.length > 0 : !!r.ans[id];
const hay = (r, id) => id === 'c_list' ? r.courses.map(courseText).join(' ') : r.ans[id] || '';
const matches = (r, id) => !S.word.trim() || hay(r, id).toLowerCase().includes(S.word.trim().toLowerCase());
function answer(r, id) {
  if (id === 'c_list') return r.courses.length ? r.courses.map(c => h('div', { className: 'course' }, h('strong', {}, hl(c.name || '（科目名なし）')), h('div', { className: 'sub' }, hl([c.teacher, c.hours, c.style].filter(Boolean).join(' / '))), c.note ? h('div', { className: 'txt' }, hl(c.note)) : null)) : h('span', { className: 'sub' }, '空欄');
  if (r.ans[id]) return h('div', { className: 'txt' }, hl(r.ans[id]));
  return h('span', { className: 'sub' }, r.unsure.includes(id) ? '「はい・いいえ」の印は文字で読めません。原本で確認してください。' : r.ans[id] === undefined ? 'この設問を見つけられませんでした。原本で確認してください。' : '空欄');
}
const go = (r, id) => { S.view = 'read'; S.cur = r; S.hit = id; draw(); document.getElementById('hit')?.scrollIntoView({ block: 'center' }); };
function card(r, id) {
  const body = h('div', {}, answer(r, id)), long = hay(r, id).length > 420 && !S.word;
  if (long) { const t = body.querySelector('.txt'); if (t && id !== 'c_list') { t.classList.add('cut'); const b = h('button', { className: 'link', onclick: () => { t.classList.remove('cut'); b.remove(); } }, '続きを読む'); body.append(b); } }
  return h('article', { className: 'card' }, h('div', { className: 'who' }, h('button', { className: 'link', title: 'この報告書を読む', onclick: () => go(r, id) }, r.univ)), h('div', { className: 'sub' }, meta(r)), body);
}
function costTable(rs) {
  const qs = SECTIONS.find(s => s.id === 'cost').q, rows = rs.filter(r => r.type === 'II' && qs.some(q => has(r, q[0])) && (!S.word.trim() || qs.some(q => has(r, q[0]) && matches(r, q[0]))));
  if (!rows.length) return none(rs, 'II');
  return h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, '報告書'), qs.map(q => h('th', {}, q[1])))), h('tbody', {}, rows.map(r => h('tr', {}, h('th', {}, h('button', { className: 'link', onclick: () => go(r, 'f_visa') }, r.univ), h('div', { className: 'sub' }, meta(r))), qs.map(q => h('td', {}, hl(r.ans[q[0]] || '−'))))))));
}
function none(rs, type) {
  const n = rs.filter(r => type === 'both' || r.type === type).length;
  const other = type === 'II' ? '留学報告書Ⅱ（帰国後）' : '留学報告書Ⅰ（渡航時）';
  return h('p', { className: 'none' }, !rs.length ? '左の木で大学を選ぶと、ここに並びます。' : !n ? 'この項目は' + other + 'にあります。選んだ範囲には入っていません。' : '当てはまる回答がありません。');
}
function compare(rs) {
  const sec = SECTIONS.find(s => s.id === S.sec), secs = SECTIONS.filter(s => s.id !== 'head');
  const tone = s => s.types === 'II' ? 'II' : 'I';
  const row = (lab, f) => h('div', { className: 'chips' }, h('span', { className: 'lab' }, lab), secs.filter(f).map(s => h('button', { className: tone(s), 'aria-pressed': String(s === sec), onclick: () => { S.sec = s.id; S.q = ''; draw(); } }, s.title)));
  const qs = sec.q.filter(q => q[0] !== 'photo' && (!S.q || q[0] === S.q));
  return [
    row('Ⅰ 渡航時', s => s.types === 'I'), row('Ⅰ・Ⅱ 両方', s => s.types === 'both'), row('Ⅱ 帰国後', s => s.types === 'II'),
    sec.id === 'cost' || sec.q.length < 2 ? null : h('div', { className: 'chips qs' }, h('span', { className: 'lab' }, sec.title + 'の設問'), [['', 'すべて'], ...sec.q.filter(q => q[0] !== 'photo')].map(q => h('button', { className: tone(sec), 'aria-pressed': String(S.q === q[0]), onclick: () => { S.q = q[0]; draw(); } }, q[1]))),
    sec.id === 'cost' ? h('section', { className: 'q II' }, h('h3', {}, '留学にかかる費用'), costTable(rs)) : qs.map(q => {
      const lim = S.more[q[0]] || (qs.length > 1 ? 24 : 60), pool = rs.filter(r => sec.types === 'both' || r.type === sec.types), hit = pool.filter(r => has(r, q[0]) && matches(r, q[0])), emp = S.blank && !S.word.trim() ? pool.filter(r => !has(r, q[0])) : [];
      return h('section', { className: 'q ' + tone(sec) }, h('h3', {}, titleOf(q[0], q[1]), h('span', {}, hit.length + ' / ' + pool.length + '本')), hit.length + emp.length ? h('div', { className: 'cards' }, [...hit, ...emp].slice(0, lim).map(r => card(r, q[0]))) : none(rs, sec.types),
        hit.length + emp.length > lim ? h('button', { style: 'margin-top:12px', onclick: () => { S.more[q[0]] = lim + 120; draw(); } }, `残り${hit.length + emp.length - lim}本も表示`) : null);
    }),
  ];
}
function read(rs) {
  if (S.word.trim()) rs = rs.filter(r => ALLQ.some(q => matches(r, q.id) && has(r, q.id)));
  if (!rs.length) return h('p', { className: 'none' }, S.word.trim() ? 'この言葉が出てくる報告書はありません。' : '左の木で大学を選ぶと、ここに並びます。');
  if (!rs.includes(S.cur)) { S.cur = rs[0]; S.hit = ''; }
  const r = S.cur;
  return h('div', { className: 'read' },
    h('nav', { className: 'list', 'aria-label': '報告書' }, rs.map(x => h('button', { 'aria-pressed': String(x === r), onclick: () => { S.cur = x; S.hit = ''; draw(); scrollTo(0, 0); } }, badge(x.type), ' ', x.univ, h('div', { className: 'sub' }, meta(x))))),
    h('article', { className: 'doc ' + r.type },
      h('div', { className: 'row' }, h('h2', {}, r.univ), badge(r.type), h('button', { style: 'margin-left:auto', onclick: () => openPdf(r) }, '原本のPDFを開く')),
      h('div', { className: 'sub' }, meta(r)),
      SECTIONS.filter(s => s.types === 'both' || s.types === r.type).map(s => {
        const qs = s.q.filter((q, i) => (has(r, q[0]) || S.blank || q[0] === S.hit) && s.q.findIndex(z => z[0] === q[0]) === i);
        return qs.length ? [h('h3', {}, s.title), h('dl', {}, qs.map(q => h('div', q[0] === S.hit ? { className: 'hit', id: 'hit' } : {}, h('dt', {}, q[1]), h('dd', {}, answer(r, q[0])))))] : null;
      }),
      r.loose ? [h('h3', {}, 'どの設問か分からなかった文'), h('div', { className: 'txt' }, hl(r.loose))] : null));
}
function report() {
  const n = S.reports.length + S.bad.length, d = h('dialog', { onclose: () => d.remove() }, h('h2', {}, `${n}本中${S.reports.length}本を読み取りました`),
    h('div', { className: 'sub' }, [S.dup ? `同じ内容のもの${S.dup}本は1本にまとめました。` : '', '「設問」は、様式の設問のうち見つかった数です。空欄の設問も数えます。'].join('')),
    h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['ファイル', '種類', '設問', '気づいたこと'].map(t => h('th', {}, t)))), h('tbody', {},
      S.bad.map(b => h('tr', {}, h('th', {}, b.path), h('td', {}, ''), h('td', {}, ''), h('td', { className: 'bad' }, b.why))),
      [...S.reports].sort((a, b) => b.miss.length - a.miss.length).map(r => h('tr', {}, h('th', {}, r.path), h('td', {}, ROMAN[r.type]), h('td', {}, `${r.want - r.miss.length} / ${r.want}`), h('td', {}, r.miss.length ? '見つからない設問: ' + r.miss.map(m => ALLQ.find(q => q.id === m).short).join('、') : '')))))),
    h('button', { className: 'main', onclick: () => d.close() }, '閉じる'));
  document.body.append(d); d.showModal();
}
const pick = (dir, label, main) => { const i = h('input', dir ? { type: 'file', multiple: true, hidden: true, onchange: fromInput } : { type: 'file', multiple: true, accept: '.zip,.pdf', hidden: true, onchange: fromInput }); if (dir) { i.setAttribute('webkitdirectory', ''); i.setAttribute('directory', ''); } return [i, h('button', { className: main ? 'main' : '', disabled: !!S.load, onclick: () => i.click() }, label)]; };
const loadBar = () => h('div', { className: 'load', role: 'status' }, S.load.all ? `読み取り中 ${S.load.n} / ${S.load.all}本` : '中身を調べています', h('div', { className: 'bar' }, h('i', { style: `width:${S.load.all ? S.load.n / S.load.all * 100 : 0}%` })));
const drawLoad = () => { const o = document.querySelector('.load'); if (o) o.replaceWith(loadBar()); };

const PRIVACY = '報告書は、このブラウザの中だけで読み取ります。どこにも送らず、アプリの側に保存もしません。';
const about = () => h('p', { className: 'sub about' }, '学生が個人で作ったもので、慶應義塾大学の公式のものではありません。報告書は入っていないので、自分で見られるものを用意してください。学内限定の報告書を、ほかの人に渡したり公開したりしないでください。');
function draw() {
  const f = document.activeElement, sel = f && f.type === 'search' ? f.selectionStart : null, sy = document.querySelector('aside')?.scrollTop || 0;
  if (!S.reports.length && !S.bad.length) {
    app.replaceChildren(h('div', { className: 'start' }, h('h1', {}, '留学報告書を、設問ごとに並べて読む'),
      h('p', {}, '慶應の留学報告書のフォルダを入れると、行き先を選んで「寮」「語学」「費用」などを全員分まとめて比べられます。'),
      h('div', { className: 'drop' }, h('p', {}, S.empty ? '留学報告書のPDFが見つかりませんでした。別のフォルダかzipを入れてください。' : 'Driveからダウンロードしたフォルダかzipを、ここにドラッグ（いくつでも、まとめて）'), h('div', { className: 'row' }, pick(true, 'フォルダを選ぶ', true), pick(false, 'zipかPDFを選ぶ'))),
      S.load ? loadBar() : null,
      h('p', { className: 'sub' }, PRIVACY + '閉じると消えるので、次に使うときはもう一度入れてください。'), about()));
    return;
  }
  const t = tree(), rs = picked(), years = [...new Set(S.reports.map(r => r.year).filter(Boolean))].sort((a, b) => b - a);
  const word = h('input', { type: 'search', placeholder: '言葉で絞る（例: Jockey）', 'aria-label': '言葉で絞る', value: S.word, oninput: e => { S.word = e.target.value; if (!e.isComposing) draw(); }, oncompositionend: e => { S.word = e.target.value; draw(); } });
  const yearSel = h('select', { onchange: e => { S.year = e.target.value; draw(); } }, h('option', { value: '' }, 'すべて'), years.map(y => h('option', { value: String(y) }, y + '年度'))); yearSel.value = S.year;
  app.replaceChildren(
    h('header', { className: 'top' }, h('h1', {}, '留学報告書くらべ'), h('button', { className: S.bad.length ? 'bad' : '', onclick: report }, S.bad.length ? `読めなかったもの ${S.bad.length}本` : `読み取り結果 ${S.reports.length}本`), pick(true, 'フォルダを追加'), pick(false, 'zipかPDFを追加'), h('button', { disabled: !!S.load || !S.files.size, title: '入れたPDFを年度ごとに整理して、1つのzipでこのパソコンに保存します', onclick: saveOne }, '1つのzipにまとめて保存')),
    S.load ? loadBar() : '', S.note ? h('div', { className: 'load', role: 'status' }, S.note) : '',
    h('div', { className: 'wrap' },
      h('aside', {}, h('div', { className: 'row' }, h('h2', {}, '行き先'), h('button', { className: 'link sub', onclick: () => { S.off.clear(); draw(); } }, 'すべて選ぶ'), h('button', { className: 'link sub', onclick: () => { S.off = new Set(t.leaves); draw(); } }, '外す')), treeView(t, '', t.leaves),
        h('div', { className: 'filters' }, h('label', {}, '年度', yearSel), h('label', {}, h('input', { type: 'checkbox', checked: S.blank, onchange: e => { S.blank = e.target.checked; draw(); } }), '空欄も表示する'))),
      h('main', {}, h('div', { className: 'tools' }, h('div', { className: 'tabs' }, [['compare', '設問で比べる'], ['read', '1本ずつ読む']].map(v => h('button', { 'aria-pressed': String(S.view === v[0]), onclick: () => { S.view = v[0]; S.hit = ''; draw(); } }, v[1]))), h('span', { className: 'sub' }, rs.length + '本を表示中'), word),
        S.view === 'compare' ? compare(rs) : read(rs), h('p', { className: 'sub about' }, PRIVACY))));
  document.querySelector('aside').scrollTop = sy;
  if (sel !== null) { word.focus(); word.setSelectionRange(sel, sel); }
}
draw();
