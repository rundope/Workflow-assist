// Exmap 그림을 명령어로 만든다 (페이지를 열지 않음). src/exmap.js를 그대로 실행하므로 페이지와 같은 그림이 나온다.
//
//   npm ci --prefix tools                      처음 한 번 (PNG 변환기 @resvg/resvg-js)
//   node tools/exmap-render.mjs --in sheet.json --out exmap.png --doc "노트 이름" [--prev 지문]
//
//   node tools/exmap-render.mjs --in sheet.json --widget exmap.jsx --doc "노트 이름" [--prev 지문]
//                                              노트용 Exmap(누르면 펼쳐지는 Claude Doc 위젯 코드). 설치도 글꼴도 필요 없음
//
//   --in     Sheet 내용 JSON. 아래 두 형식 중 하나
//            { "sheets": [ { "name": "실험 목록", "rows": [ ["ID","날짜",…], ["E-01","2026-01-05",…] ] } ] }
//            Claude Docs read(readCells)의 응답 그대로 (여러 시트면 응답의 배열)
//            여러 날 이어진 실험은 "일차"를 함께 넣는다(없어도 됨). 위젯의 펼친 카드에만 나오고 PNG에는 나오지 않는다. 응답의 배열이면 { "일차": … }를 배열에 더한다
//            { "sheets": […], "일차": { "E-01": [ { "날짜": "2026-01-06", "이름": "2일차", "요약": "노트의 첫 줄" } ] } }
//   --out    PNG 경로. 같은 이름의 .svg도 함께 만든다
//   --widget Doc 위젯 코드 경로 (.jsx). --out과 함께 써도 되고 하나만 써도 된다. 만드는 규칙은 tools/exmap-widget.mjs
//   --doc    그림 아래쪽에 찍을 대상 Doc 이름
//   --prev   지난번 지문. 같으면 아무것도 그리지 않는다
//   --force  지문이 같아도 그린다
//   --scale  PNG 배율 (기본 3)
//   --time   갱신 시각 글자 (기본: 지금, --tz 시간대. 기본 Asia/Seoul)
//
// 결과는 표준 출력에 JSON 한 줄: { changed, fingerprint, png, svg, width, height, docWidth, docHeight, count, widget, widgetWidth, widgetHeight, unknownDays }
// unknownDays: "일차"에 있으나 표에는 없는 실험 ID. 있을 때만 나오고, 그 기록은 그리지 않는다
// 만들지 않은 쪽의 항목은 빠진다. widgetHeight는 카드를 모두 접었을 때의 높이
// docWidth·docHeight는 Doc에 넣을 때 지정할 표시 크기(px). 지정하지 않으면 Doc이 그림을 본문 폭까지 늘린다.
// 지문은 갱신 시각을 뺀 "접힌 그림의 내용 전체"로 만든다. 그림에 보이는 값·Doc 이름·그리는 코드가 바뀔 때만 달라진다.
// --widget을 쓰면 지문에 위젯 내용도 들어간다. 상태·실험명·상세처럼 PNG에는 안 보이고 위젯에만 보이는 값이 바뀌어도 달라진다.
// 그래서 같은 데이터라도 --widget을 쓸 때와 안 쓸 때의 지문은 다르다. --prev에는 같은 방식으로 만든 지난번 지문을 넣는다.
// 지문 비교에는 글꼴도 PNG 변환기도 쓰지 않으므로, 변경이 없으면 설치 없이 바로 끝난다.
// Sheet 내용은 밖으로 보내지 않는다. 외부 요청은 글꼴 파일을 처음 한 번 내려받는 것뿐이다.
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import vm from 'node:vm';
import { widgetCode } from './exmap-widget.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
/* 그림 설정 고정값: 주제별 트리, 세로 배열, 선행·후속 연결선 켬. 나머지는 페이지 기본값. 페이지 링크로는 #exmap-tree-vertical-links */
/* Doc에 넣을 때의 표시 크기: 태그 글자(12.5)가 Doc 본문 글자(16 px)와 비슷해지게 1.25배. 본문 폭(672 px)을 넘지 않는다 */
const DOC_ZOOM = 1.25, DOC_COLUMN = 672;
const SETTINGS = { layout: 'tree', dir: 'down', edges: true };

/* 페이지와 같은 글꼴 (Google Fonts, SIL Open Font License·Apache License). Arimo는 Arial과 글자 폭이 같다 */
const FONT_FILES = [
  ['Arimo', 400, 'https://fonts.gstatic.com/s/arimo/v36/P5sfzZCDf9_T_3cV7NCUECyoxNk37cxsBw.ttf'],
  ['Arimo', 700, 'https://fonts.gstatic.com/s/arimo/v36/P5sfzZCDf9_T_3cV7NCUECyoxNk3CstsBw.ttf'],
  ['Noto Sans KR', 400, 'https://fonts.gstatic.com/s/notosanskr/v40/PbyxFmXiEBPT4ITbgNA5Cgms3VYcOA-vvnIzzuoyeLQ.ttf'],
  ['Noto Sans KR', 500, 'https://fonts.gstatic.com/s/notosanskr/v40/PbyxFmXiEBPT4ITbgNA5Cgms3VYcOA-vvnIzztgyeLQ.ttf'],
  ['Noto Sans KR', 700, 'https://fonts.gstatic.com/s/notosanskr/v40/PbyxFmXiEBPT4ITbgNA5Cgms3VYcOA-vvnIzzg01eLQ.ttf'],
];

/* ---------- 입력 ---------- */
export function toSheets(input) {
  const found = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (o.rows && typeof o.rows === 'object' && (o.name || o.sheet)) {
      const rows = Array.isArray(o.rows) ? o.rows : Object.keys(o.rows).map(Number).sort((a, b) => a - b).map((k) => o.rows[k]);
      if (!rows.every(Array.isArray)) throw new Error(`rows는 줄(배열)의 배열이어야 함: ${o.name || o.sheet}`);
      const name = o.name || o.sheet, same = found.find((s) => s.name === name);
      if (same) same.rows.push(...rows); else found.push({ name, rows: [...rows] }); // 여러 번에 나눠 읽은 응답은 이어 붙인다
      return;
    }
    Object.values(o).forEach(walk);
  };
  walk(input);
  for (const s of found) { const w = Math.max(0, ...s.rows.map((r) => r.length)); s.rows = s.rows.map((r) => Array.from({ length: w }, (_, j) => (r[j] == null ? '' : r[j]))); }
  if (!found.length) throw new Error('입력 JSON에서 시트(name·rows)를 찾지 못함');
  return found;
}

/* 여러 날 이어진 실험의 날짜별 기록: { 실험 ID: [{ date, name, text }] }, 날짜 순서 */
export function toDays(input) {
  const out = new Map(), t = (v) => (v == null ? '' : String(v).trim());
  for (const o of Array.isArray(input) ? input : [input]) {
    const all = o && o['일차']; if (all == null) continue;
    if (typeof all !== 'object' || Array.isArray(all)) throw new Error('"일차"는 { "실험 ID": [ … ] } 모양이어야 함');
    for (const [key, list] of Object.entries(all)) {
      const id = t(key).replace(/^'/, '');
      if (!Array.isArray(list)) throw new Error(`"일차"의 값은 목록이어야 함: ${id}`);
      for (const d of list) {
        const m = t(d && d['날짜']).match(/^(\d{4})[-.](\d{1,2})[-.](\d{1,2})$/);
        if (!m) throw new Error(`"일차"의 날짜는 2026-01-05처럼 연도까지 적어야 함: ${id} ${t(d && d['날짜'])}`);
        if (!out.has(id)) out.set(id, []);
        out.get(id).push({ date: [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-'), name: t(d['이름']), text: t(d['요약']) });
      }
    }
  }
  for (const list of out.values()) list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return out;
}

/* ---------- 그리기: src/exmap.js가 쓰는 만큼만 흉내 낸 DOM ---------- */
const escXML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
class Node {
  constructor(tag, text) { this.tag = tag; this.text = text; this.attrs = new Map(); this.kids = []; this.parent = null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  appendChild(c) { c.remove(); c.parent = this; this.kids.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  remove() { if (this.parent) { this.parent.kids = this.parent.kids.filter((x) => x !== this); this.parent = null; } }
  set innerHTML(v) { if (v !== '') throw new Error('innerHTML은 비우기만 지원'); this.kids.forEach((c) => { c.parent = null; }); this.kids = []; }
  cloneNode() { const n = new Node(this.tag, this.text); n.attrs = new Map(this.attrs); for (const c of this.kids) n.appendChild(c.cloneNode()); return n; }
  querySelectorAll(sel) {
    const tests = sel.split(',').map((s) => { const m = s.trim().match(/^(?:\[([\w-]+)\]|(\w+))$/); if (!m) throw new Error('지원하지 않는 선택자: ' + s); return (n) => (m[1] ? n.attrs.has(m[1]) : n.tag === m[2]); });
    const out = [], go = (n) => n.kids.forEach((c) => { if (c.tag && tests.some((t) => t(c))) out.push(c); go(c); });
    go(this); return out;
  }
  toString() {
    if (!this.tag) return escXML(this.text);
    const a = [...this.attrs].map(([k, v]) => ` ${k}="${escXML(v)}"`).join('');
    return this.kids.length ? `<${this.tag}${a}>${this.kids.join('')}</${this.tag}>` : `<${this.tag}${a}/>`;
  }
}
/* 글꼴 목록·색·기본 스타일은 index.html에 있는 정의를 그대로 가져온다 (두 벌로 관리하지 않으려고) */
const PARTS = [/^const NS=.*$/m, /^function svgEl\(.*$/m, /^const FONTS=\[[\s\S]*?^\];$/m, /^const HUES=\[[\s\S]*?^\];$/m, /^function mixWhite\(.*$/m, /^const defaultStyle=.*$/m];
// 페이지를 처음 열었을 때의 글자 크기는 시작 예제(rnaseq)가 정한다
const START_SIZE = /^  rnaseq\(\)\{[\s\S]*?d\.style\.fontSize=(\d+); return d;/m;
function openExmap(measure, onTree = () => {}) {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const parts = PARTS.map((re) => { const m = html.match(re); if (!m) throw new Error('index.html에서 공용 정의를 찾지 못함: ' + re); return m[0]; });
  const size = html.match(START_SIZE); if (!size) throw new Error('index.html에서 시작 글자 크기를 찾지 못함');
  const ctx2d = { font: '', measureText(s) { const m = this.font.match(/^(bold )?([\d.]+)px/); return { width: measure(String(s), +m[2], !!m[1]) }; } };
  const box = vm.createContext({
    document: { createElementNS: (_, t) => new Node(t), createTextNode: (t) => new Node(null, t), createElement: () => ({ getContext: () => ctx2d }) },
    XMLSerializer: class { serializeToString(n) { onTree(n); return String(n); } },
    requestAnimationFrame: () => {}, fail: (m) => { throw new Error(m); }, console, URLSearchParams,
  });
  vm.runInContext(`var window = globalThis;
${parts.join('\n')}
var WorkflowAssistCore = { headless: true, NS, svgEl, HUES, FONTS, mixWhite, style: () => Object.assign(defaultStyle(), { fontSize: ${size[1]} }), fontFamily: () => FONTS[0].family, lang: () => 'ko', addI18n() {}, $: () => null, $$: () => [],
  L: (s, p) => (p ? s.replace(/\\{(\\w+)\\}/g, (m, k) => (p[k] != null ? p[k] : m)) : s), toast: fail };`, box);
  vm.runInContext(readFileSync(join(ROOT, 'src', 'exmap.js'), 'utf8'), box, { filename: 'src/exmap.js' });
  return box.WorkflowAssistExmap;
}
export function draw(sheets, note, measure, tight = true) {
  let tree = null;
  const r = openExmap(measure, (n) => { tree = n; }).drawSheets(sheets, SETTINGS, note, tight);
  return Object.assign(r, { tree });
}
const roughWidth = (s, size) => s.length * size * 0.05;
/* 노트용 위젯 코드 */
export const widget = (sheets, docName, time, days) => widgetCode(openExmap(roughWidth).readModel(sheets), docName, time, days);
/* 지문: 글꼴 없이 정한 폭(아주 좁게 잡아 글자가 잘리지 않음)으로 그린 SVG의 해시 */
export const fingerprint = (sheets, docName) => createHash('sha256').update(draw(sheets, [docName], roughWidth).svg).digest('hex').slice(0, 16);

/* ---------- 글꼴 ---------- */
async function loadFonts() {
  const dir = process.env.EXMAP_FONT_DIR || join(homedir(), '.cache', 'workflow-assist-exmap');
  mkdirSync(dir, { recursive: true });
  return Promise.all(FONT_FILES.map(async ([family, weight, url]) => {
    const path = join(dir, `${family.replace(/ /g, '')}-${weight}-${url.split('/')[5]}.ttf`);
    if (!existsSync(path)) {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`글꼴을 내려받지 못함 (${r.status}): ${url}`);
      writeFileSync(path + '.part', Buffer.from(await r.arrayBuffer())); renameSync(path + '.part', path);
    }
    return { family, weight, path, ...readTTF(readFileSync(path)) };
  }));
}
/* TTF에서 글자 폭만 읽는다: cmap(형식 4·12) → hmtx */
function readTTF(b) {
  const T = {};
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) { const p = 12 + i * 16; T[b.toString('latin1', p, p + 4)] = b.readUInt32BE(p + 8); }
  const em = b.readUInt16BE(T.head + 18), nH = b.readUInt16BE(T.hhea + 34), glyphs = new Map();
  for (let i = 0, n = b.readUInt16BE(T.cmap + 2); i < n; i++) {
    const t = T.cmap + b.readUInt32BE(T.cmap + 4 + i * 8 + 4), f = b.readUInt16BE(t);
    if (f === 12) for (let k = 0, g = b.readUInt32BE(t + 12); k < g; k++) { const p = t + 16 + k * 12, a = b.readUInt32BE(p), z = b.readUInt32BE(p + 4), s = b.readUInt32BE(p + 8); for (let c = a; c <= z; c++) glyphs.set(c, s + c - a); }
    else if (f === 4) {
      const x2 = b.readUInt16BE(t + 6);
      for (let k = 0; k < x2; k += 2) {
        const end = b.readUInt16BE(t + 14 + k), st = b.readUInt16BE(t + 16 + x2 + k), dl = b.readUInt16BE(t + 16 + x2 * 2 + k), rp = t + 16 + x2 * 3 + k, ro = b.readUInt16BE(rp);
        for (let c = st; c <= end && c < 0xffff; c++) { let g = ro ? b.readUInt16BE(rp + ro + (c - st) * 2) : c; if (g || !ro) g = (g + dl) & 0xffff; if (g && !glyphs.has(c)) glyphs.set(c, g); }
      }
    }
  }
  return { has: (c) => glyphs.has(c), adv: (c) => b.readUInt16BE(T.hmtx + Math.min(glyphs.get(c), nH - 1) * 4) / em };
}

/* ---------- PNG ----------
 * 변환기(resvg)가 브라우저와 다르게 그리는 두 가지를 넘기기 전에 풀어 준다.
 *  1) 한글과 영문이 섞인 글은 한 글꼴로 바꿔 버리고 굵기도 잃는다 → 글꼴이 바뀌는 곳마다 나눠 자리를 직접 정한다
 *  2) 왼쪽을 향한 곡선 끝의 화살촉 방향을 틀린다 → 화살촉·점을 보통 도형으로 바꾼다 */
const svgNode = (tag, attrs, kids = []) => { const n = new Node(tag); for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); n.append(...kids); return n; };
function plain(tree, fontFor) {
  const root = tree.cloneNode(), swap = (n, list) => { const p = n.parent, at = p.kids.indexOf(n); n.parent = null; list.forEach((c) => { c.parent = p; }); p.kids.splice(at, 1, ...list); };
  const markers = new Map(root.querySelectorAll('marker').map((m) => [m.attrs.get('id'), m]));
  for (const p of root.querySelectorAll('path')) {
    const end = p.attrs.get('marker-end'), start = p.attrs.get('marker-start');
    if (!end && !start) continue;
    const v = p.attrs.get('d').match(/-?[\d.]+/g).map(Number), sw = +p.attrs.get('stroke-width'), out = [p];
    const put = (ref, x, y, ang) => {
      const m = ref && markers.get(ref.slice(5, -1)); if (!m) return;
      const g = (k) => +m.attrs.get(k), k = (g('markerWidth') * sw) / 10; // viewBox는 모두 0 0 10 10
      out.push(svgNode('g', { transform: `translate(${x} ${y}) rotate(${ang}) scale(${k}) translate(${-g('refX')} ${-g('refY')})` }, m.kids.map((c) => c.cloneNode())));
    };
    const [ax, ay, bx, by] = v.slice(-4);
    put(start, v[0], v[1], 0); put(end, bx, by, (Math.atan2(by - ay, bx - ax) * 180) / Math.PI);
    p.removeAttribute('marker-start'); p.removeAttribute('marker-end');
    swap(p, out);
  }
  for (const t of root.querySelectorAll('text')) {
    const runs = [], base = { size: +t.attrs.get('font-size'), weight: t.attrs.get('font-weight') || '400', fill: t.attrs.get('fill') };
    const go = (n, st) => {
      if (!n.tag) {
        let str = n.text.replace(/\s+/g, ' ');
        if (str.startsWith(' ') && (!runs.length || runs[runs.length - 1].str.endsWith(' '))) str = str.slice(1); // 브라우저처럼 이어진 빈칸은 하나로
        for (const ch of str) { const f = fontFor(ch.codePointAt(0), st.weight), last = runs[runs.length - 1]; if (last && last.f === f && last.st === st) last.str += ch; else runs.push({ f, st, str: ch }); }
        return;
      }
      const a = (k) => n.attrs.get(k), s2 = n === t ? base : { size: +(a('font-size') || st.size), weight: a('font-weight') || st.weight, fill: a('fill') || st.fill };
      n.kids.forEach((c) => go(c, s2));
    };
    go(t, base);
    const width = (q) => [...q.str].reduce((w, ch) => w + (q.f.has(ch.codePointAt(0)) ? q.f.adv(ch.codePointAt(0)) : 1), 0) * q.st.size;
    let x = +t.attrs.get('x') - (t.attrs.get('text-anchor') === 'middle' ? runs.reduce((w, q) => w + width(q), 0) / 2 : 0);
    swap(t, runs.map((q) => { const n = svgNode('text', { x, y: t.attrs.get('y'), 'font-size': q.st.size, 'font-weight': q.f.weight, 'font-family': q.f.family, fill: q.st.fill }, [new Node(null, q.str.replace(/ /g, '\u00a0'))]); x += width(q); return n; }));
  }
  return String(root);
}
async function toPNG(tree, fonts, fontFor, scale) {
  let Resvg;
  try { ({ Resvg } = await import('@resvg/resvg-js')); } catch (e) { throw new Error('PNG 변환기가 없음. 먼저 실행: npm ci --prefix tools'); }
  return new Resvg(plain(tree, fontFor), { fitTo: { mode: 'zoom', value: scale }, font: { loadSystemFonts: false, fontFiles: fonts.map((f) => f.path), defaultFontFamily: 'Noto Sans KR' } }).render().asPng();
}

/* ---------- 실행 ---------- */
async function main() {
  const { values: a } = parseArgs({ options: { in: { type: 'string' }, out: { type: 'string' }, widget: { type: 'string' }, doc: { type: 'string' }, prev: { type: 'string' }, force: { type: 'boolean' }, scale: { type: 'string', default: '3' }, time: { type: 'string' }, tz: { type: 'string', default: 'Asia/Seoul' } } });
  if (!a.in || !(a.out || a.widget) || !a.doc) throw new Error('필요한 값: --in sheet.json --out exmap.png(또는 --widget exmap.jsx) --doc "노트 이름"');
  if (a.out && !/\.png$/i.test(a.out)) throw new Error('--out은 .png로 끝나야 함');
  const input = JSON.parse(readFileSync(a.in, 'utf8')), sheets = toSheets(input), days = toDays(input);
  if (a.widget && !/\.jsx$/i.test(a.widget)) throw new Error('--widget은 .jsx로 끝나야 함');
  const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
  const png1 = a.out ? fingerprint(sheets, a.doc) : '', fp = a.widget ? sha(png1 + widget(sheets, a.doc, '', days).code) : png1;
  if (fp === a.prev && !a.force) { console.log(JSON.stringify({ changed: false, message: '변경 없음', fingerprint: fp })); return; }
  const time = a.time || new Date().toLocaleString('sv-SE', { timeZone: a.tz }).slice(0, 16), result = { changed: true, fingerprint: fp };
  if (a.out) {
    const fonts = await loadFonts();
    // 브라우저의 글꼴 고르기와 같게: Arimo(400·700)에 있는 글자는 Arimo, 없으면(한글 등) Noto Sans KR(400·500·700)
    const fontFor = (c, weight) => {
      const w = weight === 'bold' ? 700 : weight === 'normal' ? 400 : +weight, latin = fonts.find((f) => f.family === 'Arimo' && f.weight === (w >= 600 ? 700 : 400));
      return latin.has(c) ? latin : fonts.find((f) => f.family !== 'Arimo' && f.weight === (w >= 600 ? 700 : w === 500 ? 500 : 400));
    };
    const measure = (s, size, bold) => { let w = 0; for (const ch of s) { const c = ch.codePointAt(0), f = fontFor(c, bold ? 700 : 400); w += f.has(c) ? f.adv(c) : 1; } return w * size; };
    const r = draw(sheets, [a.doc, `${time} 갱신`], measure);
    const png = resolve(a.out), svg = png.replace(/\.png$/i, '.svg');
    const image = await toPNG(r.tree, fonts, fontFor, Number(a.scale) || 2);
    const docWidth = Math.min(DOC_COLUMN, Math.round(r.w * DOC_ZOOM));
    mkdirSync(dirname(png), { recursive: true });
    writeFileSync(svg, r.svg); writeFileSync(png, image);
    Object.assign(result, { png, svg, width: image.readUInt32BE(16), height: image.readUInt32BE(20), docWidth, docHeight: Math.round((docWidth * r.h) / r.w), count: r.count });
  }
  if (a.widget) {
    const w = widget(sheets, a.doc, time, days), path = resolve(a.widget);
    mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, w.code);
    Object.assign(result, { count: w.count, widget: path, widgetWidth: w.width, widgetHeight: w.height, ...(w.unknownDays.length ? { unknownDays: w.unknownDays } : {}) });
  }
  console.log(JSON.stringify(result));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error('오류: ' + e.message); process.exit(1); });
