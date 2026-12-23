/* 문단 → 공통 목록 항목. 텍스트와 PDF가 같이 쓴다. blocks = [{ page, raw, lines: [{ text, no }] }] (빈 줄로 나뉜 문단 하나씩) */
import { readDate, readTitleDate } from './dates.mjs';
import { findSpeakers, labelOf, MARK } from './speakers.mjs';

export function toRecords(file, blocks, markdown) {
  // 1. 줄마다 제목·날짜 줄인지 정한다
  let depth = 0;
  for (const b of blocks) {
    let log = false;
    b.lines.forEach((l, i) => {
      if (b.raw) return;
      const h = markdown && (/^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/.exec(l.text)
        || (/^ {0,3}(=+|-{2,})\s*$/.test(b.lines[i + 1]?.text || '') && i === 0 && l.text.trim() && b.lines.length > 1 && [0, b.lines[1].text.includes('=') ? '#' : '##', l.text.trim()]));
      if (h && h[2]) {
        if (h[0] === 0) b.lines[i + 1].skip = true;
        depth = h[1].length;
        return Object.assign(l, { head: depth, title: h[2].trim(), date: readTitleDate(h[2]) });
      }
      if (l.skip) return;
      const first = i === 0 || b.lines[i - 1].head || b.lines[i - 1].skip, d = readDate(l.text);
      if (!d || (d.weak && !first)) return;
      if (d.kind === 'line') Object.assign(l, { head: depth + 1, title: l.text.trim(), date: d });
      else if (d.kind === 'lead' && (first || log)) { log = true; Object.assign(l, { lead: depth + 1, date: d }); }
    });
  }
  // 2. 말한 사람 후보를 구간별로 모은다
  const sections = [[]];
  for (const b of blocks) for (const l of b.lines) { if (l.head) sections.push([]); else if (!b.raw && !l.skip) sections.at(-1).push(l.text); }
  const speech = findSpeakers(sections);
  // 3. 항목으로 만든다
  const records = [], unreadable = [];
  let cur = null; // 지금 걸려 있는 날짜 줄
  const push = (b, from, to, text, more) => {
    if (!text.trim()) return;
    records.push({
      id: 'r' + (records.length + 1), time: cur?.time ?? null, timeText: cur?.text ?? null, timeFrom: cur?.time ? 'heading' : null,
      speaker: null, role: null, text, heading: null, attachments: [], ...more,
      where: { file, part: null, partTitle: null, item: null, page: b.page ?? null, line: from.no ?? null, lineEnd: to.no ?? null },
    });
  };
  for (const b of blocks) {
    let open = null; // { lines, more, body }
    const close = () => {
      if (!open) return;
      const { lines, more, body } = open, rest = lines.slice(1).map((l) => l.text);
      let text = [body ?? lines[0].text, ...rest].join('\n');
      if (body === '') text = rest.join('\n').trim() ? rest.join('\n') : lines[0].text;
      push(b, lines[0], lines.at(-1), text, more);
      open = null;
    };
    for (const l of b.lines) {
      if (l.skip) continue;
      if (l.head || l.lead) close(); // 날짜가 바뀌기 전에 앞 문단을 먼저 마무리한다
      if (l.date) {
        cur = { time: l.date.time, text: l.date.text, level: l.head || l.lead };
        if (!l.date.time) unreadable.push(l.date.text);
      } else if (l.head && cur && l.head <= cur.level) cur = null; // 같거나 높은 단계의 새 제목이면 날짜 구간이 끝난다
      const self = l.date ? { timeFrom: l.date.time ? 'self' : null } : {};
      if (l.head) { push(b, l, l, l.title, { ...self, heading: l.head }); continue; }
      const s = b.raw || l.lead ? null : speech(l.text);
      if (l.lead || s) { close(); open = { lines: [l], more: { ...self, ...(s && { speaker: s.speaker }) }, body: s ? s.body : null }; continue; }
      if (open?.more.speaker && (labelOf(l.text)?.label.length <= 12 || MARK.test(l.text))) close(); // 발언 바로 아래의 "결정: …"이나 "○ …" 줄은 그 사람의 말로 넣지 않는다
      if (open) open.lines.push(l); else open = { lines: [l], more: {}, body: null };
    }
    close();
  }
  return { records, unreadable };
}
