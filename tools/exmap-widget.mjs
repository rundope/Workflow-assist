// 노트용 Exmap: Claude Doc 위젯 코드(JSX 모듈 하나)를 만든다. exmap-render.mjs --widget이 부른다. PRD §4-1.
//
// 배치: 실험 주제 → 방법 → 단계 가지(실선) 아래에 단계마다 한 기둥. 카드의 줄은 기둥끼리 맞춘다.
//   이어지는 실험은 다음 줄로 내려가고, 같은 실험에서 갈라진 실험은 같은 줄에 나란히 놓인다 → 직렬·병렬이 줄로 보인다.
//   폭은 760으로 고정이고 한 단에 기둥 MAX_COLS개까지. 넘으면 아래 단으로 내려간다.
// Doc이 위젯 코드를 검사하므로 지킬 것: 글자와 data-claude-text-id는 문자 그대로(반복문 안에서 만들지 않음), 색은 토큰만,
//   xs[i] 같은 계산 색인 금지, <style>·<use> 금지, 한 줄 코드에 작은따옴표.
import { createHash } from 'node:crypto';

const W = 760, PAD = 24, GUT = 34, MAX_COLS = 4, MAX_CARD = 260, IN = 12;
/* 코드를 Doc에 옮겨 적는 양을 줄이려고 색과 도형은 모듈 안의 짧은 이름으로 쓴다. 글자만 하나씩 문자 그대로 적는다 */
const INK = 'ink', QUIET = 'dim', LINE = 'line', ACCENT = 'hot';
/* 강조색(진행 중 테두리, 흐름 강조): 어두운 화면은 페이지와 같은 주황 #F28C28, 밝은 화면은 Doc 강조색 (2026-12-23 DH).
 * 위젯은 Doc의 화면 색을 바로 알 수 없으므로 글자색 토큰의 밝기로 가른다. 글자가 밝으면(어두운 화면) 안쪽 주황이 불투명해져 거의 전부를 차지하고,
 * 글자가 어두우면 주황이 투명해져 Doc 강조색만 남는다. 바깥의 rgb(from … / 1)은 섞으면서 옅어진 투명도를 되돌린다 */
const HOT = 'rgb(from color-mix(in srgb, var(--cds-chart-categorical-1) 0.5%, rgb(from var(--cds-text-primary) 242 140 40 / clamp(0, r - 128, 1))) r g b / 1)';
const PRELUDE = `const ink = 'var(--cds-text-primary)', dim = 'var(--cds-text-secondary)', line = 'var(--cds-chart-axis)', card = 'var(--cds-surface-1)', hot = '${HOT}'; `
  + `const tag = (n) => \`var(--cds-chart-categorical-\${n})\`; `
  + `const head = (x, y, w, h, c) => <rect x={x} y={y} width={w} height={h} rx='8' fill={c} fillOpacity='0.12' stroke={c} strokeWidth='1.25'/>; `
  + `const box = (x, y, w, h, on) => <rect x={x} y={y} width={w} height={h} rx='8' fill={on ? \`color-mix(in srgb, \${hot} 12%, \${card})\` : card} stroke={on ? hot : line} strokeWidth={on ? 2 : 1}/>; `
  + `const dot = (x, y, c) => <circle cx={x} cy={y} r='3.5' fill={c}/>; `
  + `const mark = (x, y, v) => <path d={\`M\${x} \${y}l4 \${v}l4 \${-v}\`} fill='none' stroke={line} strokeWidth='1.25'/>; `;
const F = { title: 15, head: 13, date: 12.5, name: 13, small: 11.5 };
const ONGOING = /^(진행(?!.*완료)|ongoing|in progress|running)/i, NOTHING = /^(없음|미정|none|n\/a|tbd|[-–—]+)$/i;
const DATE_ID = /^\d{4}\.\d{2}\.\d{2}(-\d+)*( \(\d+\))?$/; // 날짜로 된 실험 ID. 그날 첫 실험은 2026.01.05, 둘째는 2026.01.05-01 (src/exmap.js의 DATE_ID와 같음). 카드 맨 위에 날짜 대신 이 ID를 보여 준다

/* 글자 폭 어림값: Doc의 글꼴은 여기서 알 수 없으므로 조금 넉넉하게 잡는다 */
const chW = (c) => (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(c) ? 0.95 : c.codePointAt(0) > 0xffff ? 1.2 : /[MW@%mw]/.test(c) ? 0.9 : /[A-Z#&×→]/.test(c) ? 0.7 : /[ .,:;'|!()[\]ijlft-]/.test(c) ? 0.36 : 0.58);
const textW = (s, size) => [...s].reduce((w, c) => w + chW(c), 0) * size;
function wrap(s, size, maxW, maxLines = 99) {
  const lines = []; let cur = '';
  for (const word of String(s).trim().split(/\s+/)) {
    if (cur && textW(cur + ' ' + word, size) <= maxW) { cur += ' ' + word; continue; }
    if (cur) lines.push(cur);
    cur = '';
    for (const c of word) { if (cur && textW(cur + c, size) > maxW) { lines.push(cur); cur = ''; } cur += c; }
  }
  if (cur || !lines.length) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  let last = lines[maxLines - 1]; while (last && textW(last + '…', size) > maxW) last = last.slice(0, -1);
  return [...lines.slice(0, maxLines - 1), last.trimEnd() + '…'];
}
/* 마지막 줄에 두 글자 이하의 단어 하나만 남으면 바로 앞 단어도 함께 내린다 (2026-12-31) */
function keepTail(lines) {
  const last = lines[lines.length - 1], prev = lines[lines.length - 2], at = prev ? prev.lastIndexOf(' ') : -1;
  return at > 0 && [...last].length <= 2 ? [...lines.slice(0, -2), prev.slice(0, at), prev.slice(at + 1) + ' ' + last] : lines;
}

const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);
const jsx = (s) => String(s).replace(/[&<>{}]/g, (c) => `&#${c.charCodeAt(0)};`);
const attr = (s) => jsx(s).replace(/['"]/g, (c) => `&#${c.charCodeAt(0)};`);
const n1 = (v) => Math.round(v * 10) / 10;

/* ---------- 배치 ---------- */
/* 기둥을 단으로 나눈다: 주제 하나가 한 단에 들어가면 쪼개지 않는다 */
function toBands(leaves) {
  const bands = [], topics = [];
  for (const l of leaves) { const t = topics[topics.length - 1]; if (t && t[0].path[0].key === l.path[0].key) t.push(l); else topics.push([l]); }
  let cur = null;
  for (const t of topics) for (let i = 0; i < t.length; i += MAX_COLS) {
    const part = t.slice(i, i + MAX_COLS);
    if (!cur || cur.length + part.length > MAX_COLS) bands.push((cur = []));
    cur.push(...part);
  }
  return bands;
}
/* 카드의 줄: 날짜 순서를 거스르지 않으면서, 선행 실험과 같은 기둥의 앞 카드보다 아래 */
function toRows(cards, edges) {
  const order = [...cards].sort((a, b) => (a.n.date && b.n.date ? (a.n.date < b.n.date ? -1 : a.n.date > b.n.date ? 1 : 0) : a.n.date ? -1 : b.n.date ? 1 : 0) || a.at - b.at);
  const last = new Map(), rowOf = new Map(); let cur = 0;
  // 같은 날짜 안에서는 선행 실험이 먼저 자리를 잡게 한다
  for (let i = 0; i < order.length; i++) {
    const same = (j) => order[j].n.date === order[i].n.date;
    for (let j = i; j < order.length && same(j); j++) {
      const waits = edges.some((e) => e.to === order[j].n.id && order.some((c, k) => k >= i && k !== j && same(k) && c.n.id === e.from));
      if (!waits) { order.splice(i, 0, ...order.splice(j, 1)); break; }
    }
    const c = order[i], before = edges.filter((e) => e.to === c.n.id && rowOf.has(e.from)).map((e) => rowOf.get(e.from) + 1);
    c.row = cur = Math.max(cur, ...before, last.has(c.col) ? last.get(c.col) + 1 : 0);
    last.set(c.col, c.row); rowOf.set(c.n.id, Math.max(c.row, rowOf.get(c.n.id) ?? 0));
  }
}

/* days: 여러 날 이어진 실험의 날짜별 기록 (exmap-render.mjs의 toDays). 카드는 늘 실험마다 1장이고, 펼쳤을 때만 보인다 */
const DAY_LINES = 4; // 하루 요약은 이 줄 수까지
export function widgetCode(model, docName, time, days = new Map()) {
  const byId = new Map(model.nodes.map((n) => [n.id, n])), many = new Map();
  for (const l of model.leaves) for (const id of l.ids) many.set(id, (many.get(id) || 0) + 1);
  // 같은 태그는 늘 같은 색. 토큰이 7색뿐이라 가지 태그는 앞에서부터, 카드 안 태그는 뒤에서부터 표에 나온 순서대로 쓴다 (새 행이 늘어도 색이 안 바뀜)
  const onBranch = new Set(model.leaves.flatMap((l) => l.path.map((p) => p.tag))), hues = new Map(); let nb = 0, nc = 0;
  for (const t of model.tags) hues.set(t, onBranch.has(t) ? 2 + (nb++ % 7) : 8 - (nc++ % 7));
  const color = (tag) => (tag ? `tag(${hues.get(tag)})` : LINE);
  const used = new Set(), uniq = (s) => { let k = s, i = 2; while (used.has(k)) k = `${s}-${i++}`; used.add(k); return k; };
  const slugOf = (id) => { const s = id.replace(/[^A-Za-z0-9_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36); return /[^\x20-\x7e]/.test(id) || !s ? `${s ? s + '-' : 'x'}${hash(id)}` : s; };

  const bands = toBands(model.leaves), cols = Math.max(...bands.map((b) => b.length));
  const cardW = Math.min(MAX_CARD, Math.floor((W - PAD * 2) / cols) - GUT), pitch = cardW + GUT, x0 = Math.round((W - cols * pitch) / 2), inner = cardW - IN * 2;
  // y 좌표는 [값, 줄 번호]로 들고 있다가, 펼친 카드보다 아래 줄이면 화면에서 밀어 내린다: s(값, 줄)
  const Y = (y, k) => (k ? `s(${n1(y)}, ${k})` : String(n1(y))), P = (y, k) => (k ? `\${${Y(y, k)}}` : Y(y, k)); // 식 안에서 / 경로 글자 안에서
  const text = (id, x, y, k, size, fill, str, more = '') => `<text data-claude-text-id='${uniq(id)}' x='${n1(x)}' y=${k ? `{${Y(y, k)}}` : `'${n1(y)}'`}${size === F.small ? '' : ` fontSize='${size}'`} fill={${fill}}${more}>${jsx(str)}</text>`;
  const BOLD = ` fontWeight='600'`, MID = ` textAnchor='middle'`;
  const relOf = (e) => (model.REL[e.relation] ? e.relation : '이어짐'), styleOf = (k) => { const r = model.REL[k]; return `'${r.dash || 'none'}', ${r.w === 1.2 ? 1.25 : r.w}, ${r.op}, ${r.arrow ? 1 : 0}`; };
  const solid = [], dashed = [], heads = [], cardsOut = [], grow = [];

  /* 제목과 범례 */
  const top = [], title = wrap(`실험 흐름 · ${docName}`, F.title, W - PAD * 2);
  title.forEach((l, i) => top.push(text(i ? `title-${i + 1}` : 'title', PAD, 30 + i * 20, 0, F.title, INK, l, BOLD)));
  let y = 30 + (title.length - 1) * 20 + 26;
  top.push(`<g data-claude-anchor='legend'><line x1='${PAD}' y1='${y - 4}' x2='${PAD + 28}' y2='${y - 4}' stroke={${LINE}} strokeWidth='1.25'/>${text('legend-solid', PAD + 36, y, 0, F.small, QUIET, '실험 단계로 나뉘는 가지')}`
    + (model.rels.length ? '' : `<line x1='212' y1='${y - 4}' x2='238' y2='${y - 4}' stroke={${INK}} strokeWidth='1.25' strokeDasharray='5 4' markerEnd='url(#exmap-arrow)'/>${text('legend-dashed', 246, y, 0, F.small, QUIET, '선행 → 후속 실험')}`)
    + `<rect x='366' y='${y - 11}' width='20' height='14' rx='4' fill={${ACCENT}} fillOpacity='0.12' stroke={${ACCENT}} strokeWidth='2'/>${text('legend-ongoing', 394, y, 0, F.small, QUIET, '진행 중')}`
    + `${text('legend-tap', W - PAD, y, 0, F.small, QUIET, '카드를 누르면 상세가 펼쳐짐', ` textAnchor='end'`)}</g>`);
  /* 관계 종류를 적은 표만: 선 모양과 뜻을 한 줄씩. 관계 종류를 적지 않은 연결은 여기서 이어짐과 같은 점선으로 그린다 */
  if (model.rels.length) {
    top.push(`<g data-claude-anchor='legend-links'>${model.rels.map((q, i) => { const r = q.k ? q : { ...q, dash: model.REL['이어짐'].dash }, x = PAD; y += 20;
      return `<line x1='${x}' y1='${y - 4}' x2='${x + 28}' y2='${y - 4}' stroke={${INK}} strokeWidth='${r.w}'${r.dash ? ` strokeDasharray='${r.dash}'` : ''}${r.op < 1 ? ` opacity='${r.op}'` : ''}${r.arrow ? ` markerEnd='url(#exmap-arrow)'` : ''}/>${text(`legend-link-${i + 1}`, x + 36, y, 0, F.small, QUIET, r.text)}`; }).join('')}</g>`);
  }
  y += 24;

  /* 카드와 줄 */
  let rowBase = 0; const all = [];
  bands.forEach((band, b) => {
    const cards = band.flatMap((l, col) => l.ids.map((id, i) => ({ n: byId.get(id), b, col, at: i, key: l.path.map((p) => p.key) })));
    toRows(cards, model.edges);
    const R = Math.max(...cards.map((c) => c.row)) + 1;
    cards.forEach((c) => { c.k = rowBase + c.row; c.x = x0 + c.col * pitch + GUT; c.cx = c.x + cardW / 2; });
    Object.assign(band, { cards, k0: rowBase, R }); rowBase += R; all.push(...cards);
  });

  /* 선행·후속 점선의 길: 카드 아래로 나와 줄 사이 통로 → 기둥 왼쪽 틈 → 줄 사이 통로 → 카드 위로 들어감. 카드 위를 지나지 않는다. */
  const lanes = new Map(), laneOf = (ch, src) => { if (!lanes.has(ch)) lanes.set(ch, []); const l = lanes.get(ch); if (!l.includes(src)) l.push(src); return [ch, l.indexOf(src)]; };
  const routes = [];
  for (const [no, e] of model.edges.entries()) {
    const kindOf = relOf(e);
    const A = all.filter((c) => c.n.id === e.from), B = all.filter((c) => c.n.id === e.to);
    if (!A.length || !B.length) continue;
    const near = (a, z) => (a.b === z.b ? 0 : 8) + a.key.filter((k, i) => k !== z.key[i]).length; // 여러 가지에 나오는 실험은 가까운 쪽끼리 한 번만 잇는다
    let a = A[0], z = B[0]; for (const p of A) for (const q of B) if (near(p, q) < near(a, z)) { a = p; z = q; }
    const between = (p, q) => all.some((c) => c.b === a.b && c.col === z.col && c.row > p && c.row < q);
    if (a.b === z.b && a.col === z.col && z.row > a.row && !between(a.row, z.row)) { routes.push({ a, z, no, rel: kindOf, kind: 'straight' }); continue; }
    const src = a.k + ':' + a.col + (kindOf === '이어짐' ? '' : kindOf), out = laneOf(`${a.b}:${a.row + 1}`, src);
    if (a.b === z.b && z.row === a.row + 1) { routes.push({ a, z, no, rel: kindOf, kind: 'next', out }); continue; }
    const gut = laneOf(a.b === z.b ? `g${a.b}:${z.col}` : 'margin', src);
    routes.push({ a, z, no, rel: kindOf, kind: 'far', out, gut, into: laneOf(`${z.b}:${z.row}`, src) });
  }

  const laneY = new Map();
  bands.forEach((band, b) => {
    /* 가지 머리: 이웃한 기둥의 같은 가지는 하나로 합친다 */
    const D = band[0].path.length, k = band.k0; let parents = [];
    for (let lv = 0; lv < D; lv++) {
      const list = [];
      band.forEach((l, col) => {
        const p = l.path[lv], key = l.path.slice(0, lv + 1).map((q) => q.key).join('\u0002'), prev = list[list.length - 1];
        if (prev && prev.key === key) prev.c1 = col; else list.push({ key, p, c0: col, c1: col, again: b > 0 && bands[b - 1].some((q) => q.path.slice(0, lv + 1).map((r) => r.key).join('\u0002') === key) });
      });
      for (const h of list) {
        const left = x0 + h.c0 * pitch + GUT - 16, span = x0 + h.c1 * pitch + GUT + cardW - left, label = `${h.p.label} (${h.p.count})${h.again ? ' 이어서' : ''}`;
        h.lines = wrap(label, F.head, span - 24);
        h.w = lv === D - 1 ? span : Math.min(span, Math.ceil(Math.max(...h.lines.map((l) => textW(l, F.head)))) + 36);
        h.x = left + (span - h.w) / 2; h.cx = h.x + h.w / 2;
      }
      const hh = Math.max(...list.map((h) => h.lines.length)) * 17 + 13;
      for (const h of list) {
        const c = color(h.p.tag), id = `head-${hash(h.key)}`;
        heads.push(`<g data-claude-anchor='${uniq(id + '-box')}'>{head(${n1(h.x)}, ${Y(y, k)}, ${n1(h.w)}, ${hh}, ${c})}`
          + h.lines.map((l, i) => text(i ? `${id}-${i + 1}` : id, h.cx, y + (hh - h.lines.length * 17) / 2 + 13 + i * 17, k, F.head, INK, l, BOLD + MID)).join('') + '</g>');
        const up = parents.find((q) => q.c0 <= h.c0 && q.c1 >= h.c1);
        if (up) solid.push(Math.abs(up.cx - h.cx) < 1 ? `M${n1(up.cx)} ${P(up.y2, k)}V${P(y, k)}` : `M${n1(up.cx)} ${P(up.y2, k)}V${P(y - 13, k)}H${n1(h.cx)}V${P(y, k)}`);
        h.y2 = y + hh;
      }
      parents = list; y += hh + (lv < D - 1 ? 26 : 0);
    }
    const headY = y;

    /* 줄 높이: 접힌 카드 중 가장 높은 것. 카드 하나를 펼치면 그 줄만 늘고 아래가 밀려 내려간다 */
    for (let r = 0; r <= band.R; r++) {
      const ch = `${b}:${r}`, m = (lanes.get(ch) || []).length;
      for (let i = 0; i < m; i++) laneY.set(`${ch}/${i}`, [y + 12 + i * 8, band.k0 + r]);
      y += r === band.R ? (m ? 12 + m * 8 : 0) : Math.max(r ? 28 : 20, m ? 12 + m * 8 + 12 : 0);
      if (r === band.R) break;
      const row = band.cards.filter((c) => c.row === r);
      for (const c of row) {
        const dup = many.get(c.n.id) > 1 ? `중복 ${many.get(c.n.id)}` : '';
        c.byId = DATE_ID.test(c.n.id); c.label = c.byId ? c.n.id : c.n.date || '날짜 없음';
        c.status = [c.n.status, c.n.idea ? '아이디어' : '', c.n.check.length ? '확인 필요' : '', dup].filter(Boolean).join(' · ');
        c.inline = c.status && textW(c.label, F.date) + 10 + textW(c.status, F.small) <= inner;
        c.st = c.status && !c.inline ? wrap(c.status, F.small, inner, 2) : [];
        c.short = wrap(c.n.title, F.name, inner, 2); c.full = wrap(c.n.title, F.name, inner);
        c.nameY = 22 + c.st.length * 15; c.need = c.nameY + c.short.length * 17 + 15;
      }
      const hRow = Math.max(...row.map((c) => c.need));
      for (const c of row) { c.y = y; c.h = hRow; card(c); }
      y += hRow;
    }
    for (let col = 0; col < band.length; col++) {
      const mine = band.cards.filter((c) => c.col === col).sort((p, q) => p.row - q.row), sx = x0 + col * pitch + GUT - 9;
      mine.forEach((c, i) => { const p = mine[i - 1]; solid.push(`M${sx} ${p ? P(p.y + 14, p.k) : P(headY, band.k0)}V${P(c.y + 14, c.k)}q0 4 4 4H${c.x}`); });
    }
    y += b < bands.length - 1 ? 34 : 0;
  });

  function card(c) {
    const n = c.n, id = uniq('card-' + slugOf(n.id)), s = id.slice(5), k = c.k, on = ONGOING.test(n.status); c.cid = id;
    const head = [text(`${s}-${c.byId ? 'id' : 'date'}`, c.x + IN, c.y + 21, k, F.date, INK, c.label, BOLD)];
    if (c.inline) head.push(text(`${s}-status`, c.x + cardW - IN, c.y + 21, k, F.small, on ? INK : QUIET, c.status, ` textAnchor='end'${on ? BOLD : ''}`));
    c.st.forEach((l, i) => head.push(text(`${s}-status${i ? '-' + (i + 1) : ''}`, c.x + IN, c.y + 36 + i * 15, k, F.small, on ? INK : QUIET, l, on ? BOLD : '')));
    const name = (lines, part) => lines.map((l, i) => text(`${s}-${part}${i ? '-' + (i + 1) : ''}`, c.x + IN, c.y + c.nameY + 16 + i * 17, k, F.name, INK, l)).join('');
    const cut = c.short.join() !== c.full.join();
    /* 펼친 상세 */
    const more = []; let yy = c.y + c.nameY + c.full.length * 17 + 6;
    const block = (key, label, items) => {
      if (!items.length) return;
      yy += 18; more.push(text(`${s}-${key}`, c.x + IN, yy, k, F.small, QUIET, label));
      items.forEach(({ str, col, bold, max, tail }, i) => (tail ? keepTail : (x) => x)(wrap(str, F.small, inner - (col ? 12 : 0), max)).forEach((l, j) => {
        yy += 16;
        if (col && !j) more.push(`{dot(${c.x + IN + 4}, ${Y(yy - 4, k)}, ${col})}`);
        more.push(text(`${s}-${key}-${i + 1}${j ? '-' + (j + 1) : ''}`, c.x + IN + (col ? 12 : 0), yy, k, F.small, INK, l, bold ? BOLD : ''));
      }));
      yy += 4;
    };
    if (c.byId) block('when', '날짜', model.loose.filter((l) => l.id === n.id && l.side === 'date').slice(0, 1).map((l) => ({ str: l.text })));
    block('days', '날짜별 기록', (days.get(n.id) || []).flatMap((o) => [{ str: [o.date, o.name].filter(Boolean).join(' · '), bold: true }, ...(o.text ? [{ str: o.text, max: DAY_LINES, tail: true }] : [])]));
    if (n.result) block('result', 'Result and Discussion', [{ str: n.result }]);
    n.extra.forEach((g, i) => block(`tags${i + 1}`, g.group, g.tags.map((t) => ({ str: '#' + t, col: color(t) }))));
    const refs = (side, from, to) => [...new Set([...model.edges.filter((e) => e[from] === n.id).map((e) => e[to] + (e.relation ? ' ' + e.relation : '') + (e.reason && side === 'prev' ? ': ' + e.reason : '')), ...model.loose.filter((l) => l.id === n.id && l.side === side && !NOTHING.test(l.text)).map((l) => l.text)])].map((str) => ({ str }));
    block('prev', '선행 실험', refs('prev', 'to', 'from')); block('next', '후속 실험', refs('next', 'from', 'to'));
    block('check', '확인 필요', n.check.map((str) => ({ str })));
    const d = Math.max(0, Math.ceil(yy + 10 - c.y - c.h)), is = `open === '${id}'`;
    grow.push(`{ id: '${id}', k: ${k}, d: ${d}${n.flow.length ? `, f: ' ${n.flow.join(' ')} '` : ''} }`);
    const mx = c.x + cardW - IN - 4, my = c.y + c.h - 9; // 펼침 표시
    cardsOut.push(`<g data-claude-anchor='${id}' onClick={() => setOpen(${is} ? '' : '${id}')} style={{ cursor: 'pointer' }}>`
      + `{box(${c.x}, ${Y(c.y, k)}, ${cardW}, ${is} ? ${n1(c.h + d)} : ${n1(c.h)}, ${on})}`
      + head.join('') + (cut ? `{${is} ? <g>${name(c.full, 'full')}</g> : <g>${name(c.short, 'name')}</g>}` : name(c.full, 'name'))
      + `{${is} ? <g>${more.join('')}{mark(${mx - 4}, ${Y(my + d + 2, k)}, -4)}</g> : mark(${mx - 4}, ${Y(my - 2, k)}, 4)}</g>`);
  }

  /* 점선: 꺾이는 곳을 둥글게 */
  const path = (pts) => {
    const at = (p, dx, dy) => `${n1(p[0] + dx)} ${P(p[1] + dy, p[2])}`;
    let d = `M${n1(pts[0][0])} \${low(${n1(pts[0][1])}, ${pts[0][2]}, '${pts[0][3]}')}`; // 카드 아래 끝에서 시작
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], a = pts[i - 1], z = pts[i + 1];
      if (!z) { d += 'L' + at(p, 0, 0); break; }
      const u = [Math.sign(a[0] - p[0]), Math.sign(a[1] - p[1])], v = [Math.sign(z[0] - p[0]), Math.sign(z[1] - p[1])];
      const len = (m, q) => Math.abs(m[0] - q[0]) + Math.abs(m[1] - q[1]), r = Math.min(5, len(a, p) / 2, len(p, z) / 2);
      d += `L${at(p, u[0] * r, u[1] * r)}Q${at(p, 0, 0)} ${at(p, v[0] * r, v[1] * r)}`;
    }
    return d;
  };
  /* 관계 종류가 다른 선이 같은 카드에서 겹치지 않게 나가고 들어가는 자리를 조금씩 옮긴다 */
  const SHIFT = { '이어짐': 0, '병행': 10, '끼어듦': -10, '참고': 20 }, IN_SHIFT = { '이어짐': 0, '병행': 10, '끼어듦': 20, '참고': 30 };
  for (const { a, z, no, rel, kind, out, gut, into } of routes) {
    const dx = SHIFT[rel], sx = a.cx + dx, from = [sx, a.y + a.h, a.k, a.cid], to = (x) => [x, z.y - 1, z.k], lane = (l, x) => [x, ...laneY.get(l.join('/'))];
    const draw = (pts) => dashed.push(`{link(on, ${no}, \`${path(pts)}\`, ${styleOf(rel)})}`);
    if (kind === 'straight') { draw([from, to(z.cx + dx)]); continue; }
    const ax = z.cx + (kind === 'next' && a.col > z.col ? 1 : -1) * (18 + IN_SHIFT[rel]);
    if (kind === 'next') { draw([from, lane(out, sx), lane(out, ax), to(ax)]); continue; }
    const gx = gut[0] === 'margin' ? 16 - (gut[1] % 3) * 5 : z.x - 20 - (gut[1] % 3) * 5;
    draw([from, lane(out, sx), lane(out, gx), lane(into, gx), lane(into, ax), to(ax)]);
  }

  y += 30;
  const foot = text('updated', PAD, y, rowBase, F.small, QUIET, `실험 ${model.nodes.length}건 · ${time} 갱신`);
  const H = Math.ceil(y + 18);
  const code = `export default () => { ${PRELUDE}const [open, setOpen] = useState(''); const now = [${grow.join(', ')}].find((o) => o.id === open); const row = now ? now.k : ${rowBase}, d = now ? now.d : 0; const s = (y, k) => y + (k > row ? d : 0), low = (y, k, id) => s(y, open === id ? k + 1 : k); `
    // 연결선 하나. 카드를 펼치면 그 카드의 앞뒤 흐름(f)은 강조색, 나머지는 40%. 강조한 선이 위에 오게 두 번에 나눠 그린다
    + `const link = (on, n, path, dash, w, op, arrow) => { const hit = !!(now && now.f && now.f.includes(\` \${n} \`)); return hit === on ? <path d={path} stroke={on ? hot : ink} strokeWidth={on ? w + 1 : w} strokeDasharray={dash} opacity={on ? 1 : now && now.f ? 0.4 : op} markerEnd={arrow ? (on ? 'url(#exmap-arrow-on)' : 'url(#exmap-arrow)') : undefined}/> : null; }; `
    + `const links = (on) => <g fill='none'>${dashed.join('')}</g>; `
    + `return <svg viewBox={\`0 0 ${W} \${${H} + d}\`} fontSize='${F.small}' role='img' aria-label='${attr(`실험 흐름 · ${docName}`)}'>`
    + `<defs><marker id='exmap-arrow' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' markerHeight='7' orient='auto-start-reverse'><path d='M0 0L10 5L0 10z' fill={${INK}}/></marker><marker id='exmap-arrow-on' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='5' markerHeight='5' orient='auto-start-reverse'><path d='M0 0L10 5L0 10z' fill={${ACCENT}}/></marker></defs>`
    + top.join('')
    + `<g data-claude-anchor='branches' fill='none' stroke={${LINE}} strokeWidth='1.25'>${solid.map((d) => `<path d={\`${d}\`}/>`).join('')}</g>`
    + heads.join('')
    + `<g data-claude-anchor='links'>{links(false)}{links(true)}</g>`
    + cardsOut.join('') + foot + '</svg>; };\n';
  return { code, width: W, height: H, count: model.nodes.length, links: routes.length, unknownDays: [...days.keys()].filter((id) => !byId.has(id)) };
}
