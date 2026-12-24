/* 묶음 ID 고정. 다시 묶으면 AI가 번호를 새로 매기고 항목 번호(r1…)도 바뀌므로, 예전 묶음과 같은 기록이 가장 많이 든 새 묶음에 예전 ID를 준다.
   견주는 것은 기록 내용의 지문(keys)이다. 파일 이름, 줄 번호, 순서가 바뀌어도 이어진다. 없어진 묶음의 ID는 다시 쓰지 않는다. */
const flat = (s) => (s || '').replace(/\s+/g, ' ').trim();
const no = (id) => +(/^B(\d+)$/.exec(id)?.[1] || 0);

/** 기록 하나의 지문(53비트, 36진수). "네"처럼 짧은 글은 여러 번 나오므로 적힌 시간도 함께 쓴다 */
export function keyOf(r) {
  const text = flat(r.text), s = [r.speaker || '', text, ...r.attachments.map((a) => flat(a.name) + ' ' + flat(a.text)), text.length < 12 ? r.timeText || '' : ''].join('\n');
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** 지금까지 쓴 가장 큰 번호 */
export const lastNo = (bundles, last = 0) => bundles.reduce((n, b) => Math.max(n, no(b.id)), last);

/* 분류와 요약이 얼마나 비슷한지 0~1 (두 글자씩 견줌) */
function alike(a, b) {
  const set = (x) => { const s = flat([x.level1, x.level2, x.level3, x.summary].join(' ')); return new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2))); };
  const p = set(a), q = set(b); let n = 0; for (const x of p) if (q.has(x)) n++;
  return p.size + q.size ? (2 * n) / (p.size + q.size) : 0;
}
/* 원문의 같은 자리인지: 같은 메시지이거나 줄이 겹침 */
const samePlace = (s, r) => { const a = s.where, b = r.where; return a.file === b.file && a.part === b.part && (b.item !== null ? a.item === b.item : a.item === null && a.line !== null && b.line !== null && a.line <= b.lineEnd && b.line <= a.lineEnd); };

/** 예전 묶음(base)의 ID를 초안에 이어 준다. itemsOf(묶음) = 그 묶음에 든 기록들.
 *  @returns {{ draft, last: number, report: { kept, added, gone, guessed, split, merged } }} report에는 ID만 있고 내용은 없다 */
export function keepIds(draft, base, itemsOf) {
  const olds = base.bundles.map((b) => ({ b, keys: new Set(b.keys) }));
  if (olds.some((o) => !o.keys.size)) throw new Error('예전 묶음 파일에 기록의 지문(keys)이 없습니다. 그때의 목록과 답으로 build를 한 번 다시 해서 만든 파일을 --base로 넣어 주세요');
  const news = draft.bundles.map((b) => { const items = itemsOf(b); return { b, items, keys: new Set(items.map(keyOf)) }; });
  const pairs = [], idOf = new Map(), taken = new Set(), guessed = [];
  for (const n of news) for (const o of olds) {
    let both = 0; for (const k of n.keys) if (o.keys.has(k)) both++;
    // 작은 쪽의 절반도 겹치지 않으면 이어진 묶음으로 보지 않는다
    if (both && both * 2 >= Math.min(n.keys.size, o.keys.size)) pairs.push({ n, o, both, part: both / (n.keys.size + o.keys.size - both), like: alike(n.b, o.b) });
  }
  const take = ({ n, o }) => { if (idOf.has(n.b.id) || taken.has(o.b.id)) return false; idOf.set(n.b.id, o.b.id); taken.add(o.b.id); return true; };
  pairs.sort((p, q) => q.both - p.both || q.part - p.part || q.like - p.like || no(p.o.b.id) - no(q.o.b.id)).forEach(take);
  // 원문을 고쳐 지문이 모두 바뀐 묶음: 원문의 자리가 같고 분류·요약도 비슷하면 잇되, 짐작한 것으로 알린다
  const moved = [];
  for (const n of news) for (const o of olds) if (!idOf.has(n.b.id) && !taken.has(o.b.id) && o.b.sources.some((s) => n.items.some((r) => samePlace(s, r)))) moved.push({ n, o, like: alike(n.b, o.b) });
  for (const p of moved.filter((x) => x.like >= 0.5).sort((p, q) => q.like - p.like)) if (take(p)) guessed.push(p.o.b.id);

  let last = lastNo(base.bundles, base.lastId);
  const added = [];
  for (const n of news) if (!idOf.has(n.b.id)) { const id = 'B' + ++last; idOf.set(n.b.id, id); added.push(id); }
  const to = (id) => idOf.get(id) ?? id, changed = new Set([...idOf].filter(([a, b]) => a !== b).map(([a]) => a));
  const token = (id) => new RegExp(`(?<![A-Za-z0-9])${id}(?![A-Za-z0-9])`, 'g');
  const bundles = draft.bundles.map((b) => {
    const links = b.links.map((l) => ({ ...l, from: to(l.from), reason: changed.has(l.from) ? l.reason.replace(token(l.from), to(l.from)) : l.reason })), needsCheck = [...b.needsCheck];
    // 글 안의 "B3"은 묶음 번호인지 시료 이름인지 알 수 없으므로 고치지 않고 알린다. 연결 근거에 적힌 그 연결의 번호만 고친다
    for (const id of changed) if ([b.summary, ...b.needsCheck, ...b.links.filter((l) => l.from !== id).map((l) => l.reason)].some((t) => token(id).test(t))) needsCheck.push(`글에 적힌 ${id}이(가) 묶음 번호라면 지금은 ${to(id)}임`);
    return { ...b, id: to(b.id), links, needsCheck };
  });
  const many = (side, other) => (side === 'o' ? olds : news).map((x) => [x, pairs.filter((p) => p[side] === x).map((p) => p[other])]).filter(([, a]) => a.length > 1);
  return {
    draft: { ...draft, bundles: bundles.sort((a, b) => no(a.id) - no(b.id)) }, last,
    report: {
      kept: olds.filter((o) => taken.has(o.b.id)).map((o) => o.b.id), added, gone: olds.filter((o) => !taken.has(o.b.id)).map((o) => o.b.id), guessed,
      split: many('o', 'n').map(([o, a]) => [o.b.id, a.map((n) => to(n.b.id))]), merged: many('n', 'o').map(([n, a]) => [to(n.b.id), a.map((o) => o.b.id)]),
    },
  };
}
