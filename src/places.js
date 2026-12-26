import { norm } from './text.js';
// 地域 > 国 > (地域) > 大学。区分は慶應義塾大学国際センターの協定校一覧（2026年12月に閲覧）に合わせた
const RAW = `
アジア|中国/中国本土|北京外国語大学=Beijing Foreign Studies;北京師範大学=Beijing Normal;復旦大学=Fudan;吉林大学=Jilin;南京大学=Nanjing;南開大学=Nankai;北京大学=Peking University;中国人民大学=Renmin;上海交通大学=Shanghai Jiao Tong;清華大学=Tsinghua;西安交通大学=Xi'an Jiaotong;浙江大学=Zhejiang
アジア|中国/香港|香港城市大学=City University of Hong Kong;香港中文大学=Chinese University of Hong Kong;香港大学=The University of Hong Kong
アジア|中国/マカオ|マカオ大学=University of Macau
アジア|韓国|梨花女子大学=Ewha;高麗大学=Korea University;釜山大学=Pusan;ソウル国立大学=Seoul National;延世大学=Yonsei
アジア|台湾|国立政治大学=Chengchi;国立成功大学=Cheng Kung;国立台湾大学=National Taiwan University
アジア|シンガポール|シンガポール国立大学=National University of Singapore;シンガポールマネジメント大学=Singapore Management;シンガポール工科デザイン大学=Singapore University of Technology
アジア|タイ|チュラロンコン大学=Chulalongkorn
アジア|ベトナム|貿易大学=Foreign Trade University
アジア|インドネシア|インドネシア大学=Universitas Indonesia,University of Indonesia
アジア|マレーシア|マラヤ大学=Universiti Malaya,University of Malaya
アジア|フィリピン|フィリピン大学=University of the Philippines
オセアニア|オーストラリア|オーストラリア国立大学=Australian National;メルボルン大学=Melbourne;ニューサウスウェールズ大学=New South Wales;クイーンズランド大学,クィーンズランド大学=Queensland;シドニー大学=Sydney
オセアニア|ニュージーランド|オークランド大学=Auckland;オタゴ大学=Otago
北アメリカ|カナダ|コンコルディア大学=Concordia;マギル大学=McGill;クィーンズ大学,クイーンズ大学=Queen's University;サイモン・フレーザー大学,サイモンフレーザー大学=Simon Fraser;ブリティッシュ・コロンビア大学,ブリティッシュコロンビア大学=British Columbia;モントリオール大学=Université de Montréal;カルガリー大学=Calgary;トロント大学=Toronto;ヨーク大学（カナダ）=York University
北アメリカ|アメリカ|アレゲニー大学=Allegheny;アメリカン大学=American University;ボストン大学=Boston University;ブランダイス大学=Brandeis;ブラウン大学=Brown University;ブリンマー大学=Bryn Mawr;カーネギーメロン大学=Carnegie Mellon;ダートマス大学=Dartmouth;ジョージタウン大学=Georgetown;イリノイ・ウェズリアン大学=Illinois Wesleyan;マンハッタンビル大学=Manhattanville;ライス大学=Rice University;ウィリアム・アンド・メアリー大学,ウィリアムアンドメアリー大学=William & Mary,William and Mary;ノースカロライナ大学=North Carolina;カリフォルニア大学=University of California;ハワイ大学=Hawai;イリノイ大学=University of Illinois;メリーランド大学=Maryland;ノートルダム大学=Notre Dame;ペンシルバニア大学=University of Pennsylvania;ワシントン大学=University of Washington;ウィスコンシン大学=Wisconsin;ウェスタンミシガン大学=Western Michigan
中央・南アメリカ|アルゼンチン|トルクァト・ディ・テラ大学=Torcuato Di Tella
中央・南アメリカ|メキシコ|モンテレイ工科大学=Monterrey
ヨーロッパ・中東|オーストリア|ウィーン経済・経営大学=Vienna University of Economics,WU
ヨーロッパ・中東|ベルギー|アントワープ大学=Antwerp
ヨーロッパ・中東|デンマーク|オーフス大学=Aarhus
ヨーロッパ・中東|フィンランド|ヘルシンキ大学=Helsinki
ヨーロッパ・中東|フランス|高等師範学校=École normale;EDHEC 経営大学院=EDHEC;エセック経済商科大学院大学=ESSEC;HEC経営大学院=HEC Paris;国立東洋言語文化大学=INALCO;リヨン第3大学=Lyon 3;パリ政治学院=Sciences Po;トゥールーズ大学=Toulouse;ストラスブール大学=Strasbourg;コート・ダジュール大学=Côte d'Azur;パリ第1大学=Paris 1;パリ・シテ大学=Paris Cité;ソルボンヌ・ヌーヴェル大学=Sorbonne Nouvelle
ヨーロッパ・中東|ドイツ|ベルリン自由大学=Freie Universität;デュッセルドルフ大学=Düsseldorf;ハレ大学=Halle;アーヘン工科大学=Aachen;ザールラント大学=Saarland;ダルムシュタット工科大学=Darmstadt;ミュンヘン工科大学=München,Munich;ドレスデン工科大学=Dresden;ボン大学=University of Bonn;ケルン大学=Cologne;ジーゲン大学=Siegen;WHUオットー・バイスハイム経営大学=WHU
ヨーロッパ・中東|ギリシャ|アテネ大学=Athens
ヨーロッパ・中東|ハンガリー|ペーチ大学=Pécs
ヨーロッパ・中東|アイルランド|ユニバーシティ・カレッジ・ダブリン=University College Dublin
ヨーロッパ・中東|イタリア|ヴェネツィア大学=Venice;ナポリ東洋大学=Naples;ローマ大学=Sapienza;ボッコーニ大学=Bocconi;ミラノ大学=Milano,Milan;パヴィア大学=Pavia
ヨーロッパ・中東|オランダ|エラスムス大学=Erasmus;ライデン大学=Leiden;アムステルダム自由大学=VU Amsterdam;アムステルダム大学=University of Amsterdam
ヨーロッパ・中東|ノルウェー|ベルゲン大学=Bergen;オスロ大学=Oslo
ヨーロッパ・中東|ポーランド|ワルシャワ大学=Warsaw
ヨーロッパ・中東|ロシア|極東連邦大学=Far Eastern Federal;モスクワ国立大学=Moscow;サンクト・ペテルブルク国立大学,サンクトペテルブルク=Saint Petersburg,St. Petersburg
ヨーロッパ・中東|スペイン|ESADEビジネススクール=ESADE;ポンペウ・ファブラ大学=Pompeu Fabra;サラマンカ大学=Salamanca;バルセロナ自治大学=Barcelona;ナバラ大学=Navarra
ヨーロッパ・中東|スウェーデン|王立工科大学=KTH;ルンド大学=Lund;エレブルー大学=Örebro;ヨーテボリ大学=Gothenburg;ウプサラ大学=Uppsala
ヨーロッパ・中東|スイス|ベルン大学=University of Bern;ジュネーブ大学=Geneva;ローザンヌ大学=Lausanne;ザンクトガレン大学=Gallen;チューリヒ大学,チューリッヒ大学=Zurich
ヨーロッパ・中東|トルコ|ボアジチ大学=Boğaziçi,Bogazici
ヨーロッパ・中東|イギリス|カーディフ大学=Cardiff;ダラム大学=Durham;キングス・カレッジ・ロンドン=King's College;ロンドン大学ロイヤルホロウェイ=Royal Holloway;ロンドン大学東洋アフリカ学院=SOAS;エジンバラ大学,エディンバラ大学=Edinburgh;マンチェスター大学=Manchester;シェフィールド大学=Sheffield;ウォーリック大学=Warwick;バーミンガム大学=Birmingham;グラスゴー大学=Glasgow;サウサンプトン大学=Southampton;セント・アンドリューズ大学=St Andrews;ヨーク大学（英国）=University of York
`;
const UNI = [], COUNTRY = [];
for (const line of RAW.trim().split('\n')) {
  const [region, country, list] = line.split('|'), path = [region, ...country.split('/')];
  COUNTRY.push([path[path.length - 1], path]); 
  for (const u of list.split(';')) {
    const [ja, en = ''] = u.split('='), names = ja.split(',');
    UNI.push({ name: names[0], path, ja: names.map(n => norm(n.replace(/（.*/, ''))), en: en.split(',').filter(Boolean).map(norm) });
  }
}
for (const [a, c] of [['米国', 'アメリカ'], ['英国', 'イギリス'], ['アメリカ合衆国', 'アメリカ'], ['ニュージーランド', 'ニュージーランド']]) { const f = COUNTRY.find(x => x[0] === c); if (f) COUNTRY.push([a, f[1]]); }
COUNTRY.push(['中国', ['アジア', '中国', '中国本土']]);
COUNTRY.sort((a, b) => b[0].length - a[0].length);
const COUNTRY_JA = { 中華人民共和国: '中国', 大韓民国: '韓国', アメリカ合衆国: 'アメリカ', 米国: 'アメリカ', 英国: 'イギリス', 連合王国: 'イギリス' };
const REGION = [[/アジア|asia/, 'アジア'], [/オセアニア|oceania/, 'オセアニア'], [/北アメリカ|北米|northamerica/, '北アメリカ'], [/中央|南アメリカ|中南米|southamerica|latin/, '中央・南アメリカ'], [/ヨーロッパ|欧州|中東|europe/, 'ヨーロッパ・中東'], [/アフリカ|africa/, 'アフリカ']];

function find(text) {
  const t = norm(text); let best = null, score = 0;
  for (const u of UNI) for (const [arr, bonus] of [[u.ja, 100], [u.en, 0]]) for (const n of arr) {
    if (t.includes(n) && n.length + bonus > score) {
      if (n.length < 4 && !new RegExp('(^|[^a-z])' + n + '([^a-z]|$)').test(t)) continue;
      best = u; score = n.length + bonus;
    }
  }
  if (best && best.name.startsWith('ヨーク大学')) best = UNI.find(u => u.name === (/universityofyork|英国|イギリス|uk/.test(t) ? 'ヨーク大学（英国）' : 'ヨーク大学（カナダ）'));
  return best;
}

// 「地域/国/大学/…」の地域が何番目か。zip の名前などで外側に同じ言葉があるときは、内側を採る
export function regionAt(segs) {
  for (let i = segs.length - 3; i >= 0; i--) if (REGION.some(r => r[0].test(norm(segs[i]))) && !/大学|univ|プログラム|\.zip$/i.test(segs[i]) && !/20\d\d|渡航時|帰国/.test(segs[i + 2])) return i;
  return -1;
}

// ファイル名とフォルダ名と本文の「留学先」から、木の中の場所（複数ありうる）を決める
export function locate(filePath, dest = '') {
  const segs = filePath.normalize('NFC').split('/'), file = segs.pop().replace(/\.pdf$/i, '');
  if (/3\s*(campus|キャンパス)|東アジアリーダーシップ/i.test(file.normalize('NFKC'))) {
    const n = '3キャンパス（延世・香港大）'; return { univ: n, paths: [['アジア', '中国', '香港', n], ['アジア', '韓国', n]] };
  }
  // Drive の並び「地域/国/大学/渡航時/ファイル」がそのまま残っていれば、それを使う（一覧にない大学も置ける）
  const ja = s => s.replace(/　/g, ' ').replace(/\s*[A-Za-zÀ-ž(（].*$/, '').trim() || s.trim();
  const ri = regionAt(segs);
  if (ri >= 0) {
    const u = find(segs[ri + 2]) || find(file), region = REGION.find(r => r[0].test(norm(segs[ri])))[1];
    if (u) return { univ: u.name, paths: [[...u.path, u.name]] };
    return { univ: ja(segs[ri + 2]), paths: [[region, COUNTRY_JA[ja(segs[ri + 1])] || ja(segs[ri + 1]), ja(segs[ri + 2])]] };
  }
  const u = find(file) || find(dest);
  if (u) return { univ: u.name, paths: [[...u.path, u.name]] };
  const raw = file.replace(/-[^-]*(学部|研究科)[^-]*(-.*)?$/, '').trim();
  const univ = (/^[^A-Za-z]*(大学院大学|大学|学院)/.exec(raw) || [])[0] || raw || '大学名不明';
  const c = COUNTRY.find(c => dest.includes(c[0]));
  if (c) return { univ, paths: [[...c[1], univ]] };
  const f = norm(segs.join('/')), r = REGION.find(r => r[0].test(f));
  return { univ, paths: [[r ? r[1] : '地域不明', '国が分からないもの', univ]] };
}
export function facultyOf(filePath, faculty = '') {
  const f = filePath.normalize('NFC').split('/').pop().replace(/\.pdf$/i, '');
  const m = /-([^-]*(?:学部|研究科|課程)[^-]*)-([^-(（]+)/.exec(f);
  return m ? m[1].trim() + m[2].trim() : faculty.replace(/\s+/g, '');
}
// フォルダ名やzipの名前にある年度。Drive が付ける日時（20261226T…）は年度ではないので除く
export const yearIn = p => { const m = /(?<!\d)(20[12]\d)(?!\d)/.exec(p.normalize('NFKC').split('/').slice(0, -1).join('/').replace(/20\d{6}T\d+Z/g, '')); return m ? +m[1] : null; };
// 1つにまとめるときの置き場所。年度をいちばん上にして、違う年度の同じ名前のファイルがぶつからないようにする
export function tidyPath(path) {
  const segs = path.split('/'), dirs = segs.slice(0, -1), at = regionAt(dirs), y = yearIn(path);
  const rest = at >= 0 ? segs.slice(at) : segs.filter((s, i) => i === segs.length - 1 || !(/\.zip$/i.test(s) || yearIn(s + '/x') === y && y));
  return [y ? y + '年度' : '年度フォルダなし', ...rest.filter(s => s !== '年度フォルダなし' && s !== '..' && s !== '.' && s)].join('/');
}
