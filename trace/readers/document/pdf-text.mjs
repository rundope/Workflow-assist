/* PDF 쪽 → 글자 줄 → 문단. 글자는 파일에 적힌 순서대로 읽고, 위치는 줄·띄어쓰기·문단을 나누는 데만 쓴다. */
import { Lexer, Name, Op, Pdf, Stream } from './pdf.mjs';
import { loadFont, pdfString } from './pdf-font.mjs';

const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const ONE = [1, 0, 0, 1, 0, 0];

async function readPage(pdf, page, fonts) {
  const pieces = [], seen = { images: 0, area: 0, curves: 0, vertical: false };
  const contents = await pdf.of(page.dict, 'Contents'), parts = [];
  for (const c of Array.isArray(contents) ? contents : [contents]) { const s = await pdf.get(c); if (s instanceof Stream) parts.push(await pdf.data(s), Uint8Array.of(10)); }
  if (!parts.length && contents && !(Array.isArray(contents) && !contents.length)) throw new Error('본문이 없음');
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((n, p) => (all.set(p, n), n + p.length), 0);

  const image = (ctm) => { seen.images++; seen.area = Math.max(seen.area, Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])); };
  const run = async (bytes, res, start, depth) => {
    const lx = new Lexer(bytes), stack = [], marks = [];
    let g = { ctm: start, font: null, size: 0, tc: 0, tw: 0, th: 1, tl: 0, rise: 0 }, tm = ONE, tlm = ONE, a = [];
    const show = (b) => {
      if (!g.font || !(b instanceof Uint8Array)) return;
      const m = mul(tm, g.ctm), sx = Math.hypot(m[0], m[1]), size = Math.abs(g.size) * Math.hypot(m[2], m[3]);
      if (g.font.vertical) seen.vertical = true;
      let text = '', bad = 0, adv = 0;
      for (const c of g.font.decode(b)) { if (c.text == null) bad++; else text += c.text; adv += ((c.w / 1000) * g.size + g.tc + (c.space ? g.tw : 0)) * g.th; }
      const act = marks.find((x) => x.text != null);
      if (act) { text = act.used ? '' : act.text; act.used = true; bad = 0; }
      if (size > 0 && sx > 0) {
        const dx = m[0] / sx, dy = m[1] / sx, x = g.rise * m[2] + m[4], y = g.rise * m[3] + m[5], u = x * dx + y * dy;
        pieces.push({ text, bad, u0: u, u1: u + adv * sx, v: y * dx - x * dy, size, dx, dy });
      }
      tm = mul([1, 0, 0, 1, adv, 0], tm);
    };
    const line = (x, y) => { tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; };
    for (;;) {
      const t = lx.next();
      if (!(t instanceof Op)) { a.push(t); continue; }
      if (t.v === '') break;
      const n = (i) => (typeof a[i] === 'number' ? a[i] : 0);
      switch (t.v) {
        case 'q': stack.push(g); g = { ...g }; break;
        case 'Q': if (stack.length) g = stack.pop(); break;
        case 'cm': g.ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], g.ctm); break;
        case 'BT': tm = tlm = ONE; break;
        case 'Tf': {
          const ref = (await pdf.of(res, 'Font'))?.get(a[0]?.v), d = await pdf.get(ref);
          if (d instanceof Map && !fonts.has(d)) fonts.set(d, await loadFont(pdf, d));
          g.font = fonts.get(d) || null; g.size = n(1); break;
        }
        case 'Tc': g.tc = n(0); break;
        case 'Tw': g.tw = n(0); break;
        case 'Tz': g.th = n(0) / 100; break;
        case 'TL': g.tl = n(0); break;
        case 'Ts': g.rise = n(0); break;
        case 'Td': line(n(0), n(1)); break;
        case 'TD': g.tl = -n(1); line(n(0), n(1)); break;
        case 'Tm': tm = tlm = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
        case 'T*': line(0, -g.tl); break;
        case 'Tj': show(a[0]); break;
        case "'": line(0, -g.tl); show(a[0]); break;
        case '"': g.tw = n(0); g.tc = n(1); line(0, -g.tl); show(a[2]); break;
        case 'TJ': for (const x of Array.isArray(a[0]) ? a[0] : []) { if (typeof x === 'number') tm = mul([1, 0, 0, 1, (-x / 1000) * g.size * g.th, 0], tm); else show(x); } break;
        case 'BMC': marks.push({}); break;
        case 'BDC': {
          const p = a[1] instanceof Name ? await pdf.get((await pdf.of(res, 'Properties'))?.get(a[1].v)) : a[1], s = await pdf.of(p, 'ActualText');
          marks.push(s instanceof Uint8Array ? { text: pdfString(s) } : {}); break;
        }
        case 'EMC': marks.pop(); break;
        case 'c': case 'v': case 'y': seen.curves++; break;
        case 'BI': { // 본문 안 그림: 그림 값은 건너뛴다
          image(g.ctm);
          for (let k; (k = lx.next()) && !(k instanceof Op && (k.v === 'ID' || k.v === '')););
          const w = (i) => i >= bytes.length || [0, 9, 10, 13, 32].includes(bytes[i]);
          let p = lx.p + 1;
          while (p < bytes.length && !(bytes[p] === 69 && bytes[p + 1] === 73 && w(p - 1) && w(p + 2) && !bytes.subarray(p + 2, p + 12).some((c) => c > 126))) p++;
          lx.p = p + 2; break;
        }
        case 'Do': {
          const x = await pdf.get((await pdf.of(res, 'XObject'))?.get(a[0]?.v));
          if (!(x instanceof Stream)) break;
          const kind = (await pdf.of(x.dict, 'Subtype'))?.v;
          if (kind === 'Image') image(g.ctm);
          else if (kind === 'Form' && depth < 12) await run(await pdf.data(x), (await pdf.of(x.dict, 'Resources')) || res, mul((await pdf.of(x.dict, 'Matrix')) || ONE, g.ctm), depth + 1);
          break;
        }
      }
      a = [];
    }
  };
  await run(all, page.res, ONE, 0);
  return { pieces, seen };
}

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3\uf900-\ufaff]/, SUP = { '+': '⁺', '-': '⁻', '−': '⁻' };
const raise = (s) => s.replace(/[\d+\-−]/g, (c) => SUP[c] || '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]);
/** 낱말 사이로 볼 틈인지. 한글과 숫자·영문 사이는 프로그램이 저절로 조금 벌리므로 더 넓을 때만 띄어쓰기로 본다 */
const isSpace = (gap, size, a, b) => gap > (CJK.test(a) !== CJK.test(b) ? 0.28 : 0.18) * size;

/** 글자 조각 → 줄 */
function toLines(pieces) {
  const lines = [], drawn = new Map();
  let l = null;
  for (const p of pieces) {
    if (!p.text && !p.bad) { if (l && p.u1 > l.u1 && Math.abs(p.v - l.v) < 0.3 * l.size) l.u1 = p.u1; continue; }
    if (p.text.trim()) { // 굵게 보이려고 같은 자리에 두 번 그린 글자는 한 번만 쓴다
      const old = drawn.get(p.text) || [];
      if (old.some((o) => Math.abs(o.u0 - p.u0) < 0.12 * p.size && Math.abs(o.v - p.v) < 0.12 * p.size && o.dx === p.dx)) continue;
      drawn.set(p.text, [...old.slice(-20), p]);
    }
    const same = l && Math.abs(l.dx - p.dx) < 0.02 && Math.abs(l.dy - p.dy) < 0.02 && Math.abs(p.v - l.v) < 0.5 * Math.max(l.size, p.size) && p.u0 > l.u1 - 0.6 * l.size;
    if (!same) { if (!p.text.trim() && !p.bad) continue; lines.push(l = { text: '', bad: 0, u0: p.u0, u1: p.u0, v: p.v, size: 0, dx: p.dx, dy: p.dy }); }
    if (l.text && !/\s$/.test(l.text) && !/^\s/.test(p.text) && isSpace(p.u0 - l.u1, Math.max(p.size, l.size * 0.7), l.text.slice(-1), p.text.slice(0, 1))) l.text += ' ';
    // 위로 올려 쓴 숫자를 그대로 이으면 10³이 103이 되므로 위첨자 문자로 적는다
    const sup = l.size && p.size < 0.9 * l.size && p.v - l.v > 0.15 * l.size && /^[\d+\-−]+$/.test(p.text.trim());
    if (p.size > l.size * 1.2 && p.text.trim()) l.v = p.v; // 위첨자로 시작한 줄은 본문 글자의 높이를 기준으로 삼는다
    l.text += sup ? raise(p.text) : p.text; l.bad += p.bad; l.u1 = Math.max(l.u1, p.u1); if (p.text.trim() || !l.size) l.size = Math.max(l.size, p.size);
  }
  for (const x of lines) x.text = x.text.trim();
  return lines.filter((x) => x.text || x.bad);
}

/** 줄 → 문단. 본문 줄 간격보다 눈에 띄게 벌어진 곳, 글자 크기가 바뀐 곳, 단이 바뀐 곳에서 나눈다 */
function toBlocks(pages) {
  const gap = (p, l) => (p.v - l.v) / Math.max(p.size, l.size), wrapped = [], every = [];
  for (const { lines } of pages) {
    const right = Math.max(...lines.map((l) => l.u1));
    lines.forEach((l, i) => {
      const p = lines[i - 1], r = p && gap(p, l);
      if (!p || !(r > 0.6 && r < 3)) return;
      every.push(r);
      const word = ((l.u1 - l.u0) * l.text.split(/\s/)[0].length) / Math.max(1, l.text.length);
      if (p.u1 + word > right) wrapped.push(r); // 다음 낱말이 들어갈 자리가 없어 넘어간 줄 = 같은 문단
    });
  }
  wrapped.sort((a, b) => a - b);
  const body = wrapped.length ? wrapped[wrapped.length >> 1] : every.reduce((a, b) => Math.min(a, b), 1.7), blocks = [];
  for (const { no, lines } of pages) {
    let cur = null, prev = null;
    for (const l of lines) {
      const r = prev && gap(prev, l), turn = prev && Math.abs(prev.dx - l.dx) + Math.abs(prev.dy - l.dy) > 0.05;
      const ratio = prev && Math.max(prev.size, l.size) / Math.min(prev.size, l.size);
      if (!prev || l.bad || prev.bad || turn || r > body * 1.25 || r < -0.5 || ratio > 1.15) cur = null;
      prev = l;
      if (l.bad) continue;
      if (!cur) blocks.push(cur = { page: no, lines: [] });
      cur.lines.push({ text: l.text });
    }
  }
  return blocks;
}

/** 쪽 위에 얹힌 글(입력 양식에 채운 값, 메모·글상자 주석)의 개수. 본문과 순서를 정할 수 없어 항목으로 만들지 않고 알리기만 한다 */
async function countNotes(pdf, page) {
  const n = { form: 0, note: 0 }, list = await pdf.of(page.dict, 'Annots');
  for (const ref of Array.isArray(list) ? list : []) {
    const a = await pdf.get(ref), kind = (await pdf.of(a, 'Subtype'))?.v, filled = (s) => s instanceof Uint8Array && pdfString(s).trim();
    if (kind === 'Widget') { if (filled(await pdf.of(a, 'V')) || filled(await pdf.of(await pdf.of(a, 'Parent'), 'V'))) n.form++; }
    else if (!['Link', 'Popup'].includes(kind) && filled(await pdf.of(a, 'Contents'))) n.note++;
  }
  return n;
}

export async function readPdf(bytes) {
  const problems = [], fail = (count, why) => problems.push({ code: 'page-unreadable', count, message: why });
  let pdf, list = [];
  try { pdf = await Pdf.open(bytes); list = await pdf.pages(); } catch { /* 아래에서 알린다 */ }
  if (pdf?.encrypted) { fail(list.length || 1, '암호가 걸린 PDF라 읽지 못했습니다'); return { blocks: [], problems }; }
  if (!list.length) { fail(1, 'PDF 구조가 깨져 읽지 못했습니다'); return { blocks: [], problems }; }
  const pages = [], why = new Map(), fonts = new Map(), lost = [], extra = { form: 0, note: 0 };
  const skip = (k, no) => why.set(k, [...(why.get(k) || []), no]);
  for (const [i, page] of list.entries()) {
    const no = i + 1;
    let got;
    try { const n = await countNotes(pdf, page); extra.form += n.form; extra.note += n.note; } catch { /* 깨진 주석은 세지 않는다 */ }
    try { got = await readPage(pdf, page, fonts); } catch { skip('내용을 해석하지 못했습니다', no); continue; }
    const { pieces, seen } = got;
    if (seen.vertical) { skip('세로쓰기라 읽지 못했습니다', no); continue; }
    const lines = toLines(pieces), good = lines.filter((l) => !l.bad), box = await pdf.of(page.dict, 'MediaBox');
    const chars = good.reduce((n, l) => n + l.text.replace(/\s/g, '').length, 0);
    if (!good.length) {
      if (lines.length) skip('글자표가 없어 어떤 글자인지 알 수 없습니다', no);
      else if (seen.images || seen.curves > 50) skip('글자 정보가 없는 그림(스캔본)입니다', no);
      continue;
    }
    if (chars < 100 && Array.isArray(box) && seen.area > 0.6 * Math.abs((box[2] - box[0]) * (box[3] - box[1]))) skip('쪽 대부분이 그림이라 그림 속 글자는 읽지 못했습니다', no);
    for (const l of lines) if (l.bad) lost.push(no);
    pages.push({ no, lines });
  }
  const where = (a) => { const u = [...new Set(a)]; return u.slice(0, 10).join(', ') + '쪽' + (u.length > 10 ? ' 등' : ''); };
  for (const [k, a] of why) fail(a.length, `${where(a)}: ${k}`);
  if (lost.length) problems.push({ code: 'line-unreadable', count: lost.length, message: `글자표에 없는 글자가 있어 넣지 않은 줄이 ${lost.length}개 있습니다: ${where(lost)}` });
  if (extra.form + extra.note) problems.push({ code: 'hidden-omitted', count: extra.form + extra.note, message: `본문이 아닌 글을 뺐습니다: 입력 양식에 채운 값 ${extra.form}개, 주석 ${extra.note}개` });
  if (!pages.length && !problems.some((p) => p.code !== 'hidden-omitted')) fail(list.length, '글자를 찾지 못했습니다');
  return { blocks: toBlocks(pages), problems };
}
