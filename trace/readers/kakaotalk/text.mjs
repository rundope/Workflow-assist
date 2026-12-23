/* .txt 내보내기. 한 파일은 한 가지 모양만 쓰므로 가장 많이 나온 모양을 먼저 정하고 그 모양의 머리글만 인정한다.
   그래야 다른 기기의 내보내기를 메시지 안에 붙여 넣은 줄을 새 메시지로 잘못 자르지 않는다. */
import { CLOCK, DATES, isoClock, isoDate, join } from './time.mjs';
import { isNotice } from './notice.mjs';

const PC_DATE = /^-{15} (.*\d{4}.*) -{15}$/s;
const pc = (clock) => ({ pc: true, head: new RegExp(String.raw`^\[(.+?)\] \[(${clock})\](?: (.*))?$`, 's') });
const mobile = (date) => ({ pc: false, head: new RegExp(String.raw`^(${date}(?:,| at)? ${CLOCK})(, |: )(.*)$`, 's') });
const STYLES = [
  pc(String.raw`(?:오전|오후) \d{1,2}:\d{2}`), pc(String.raw`\d{1,2}:\d{2}\s[AP]M`), pc(String.raw`\d{1,2}:\d{2}`),
  ...Object.values(DATES).map(mobile),
];
const DAY_LINE = new RegExp(String.raw`^(?:(?:${DATES.korean}|${DATES.dotted}) [월화수목금토일]요일|[A-Z][a-z]+day, ${DATES.english})$`);
const TITLE = /^(.+?)(?: ?님과| \(\d+명\)과?)? 카카오톡 대화$|^KakaoTalk Chats with (.+)$/;
const SAVED = /^(?:저장한 날짜|Date Saved) ?:/;
const blank = (s) => s.trim() === '';

/** @returns {object|null} 카카오톡 .txt가 아니면 null */
export function findStyle(text) {
  const all = text.split('\n'), top = all.filter((l) => !blank(l)).slice(0, 20);
  const counts = STYLES.map((s) => all.reduce((n, l) => n + (s.head.test(l) || (s.pc && PC_DATE.test(l)) ? 1 : 0), 0));
  const best = Math.max(...counts), style = STYLES[counts.indexOf(best)];
  if (TITLE.test(top[0] || '') && SAVED.test(top[1] || '')) return style;
  return best >= 2 && top.some((l) => style.head.test(l)) ? style : null; // 나눠 저장한 뒤쪽 파일처럼 제목이 없는 경우
}

export function readText(text, style) {
  const all = text.split('\n'), items = [];
  let unreadable = 0, at = 0, cur = null;
  let day = null, dayText = null; // PC: 위쪽 날짜 줄
  let lastDate = null; // 모바일: 바로 앞 머리글의 날짜

  // 제목과 저장한 날짜는 대화가 아니므로 항목으로 만들지 않는다
  while (at < all.length && blank(all[at])) at++;
  // 제목 모양은 버전마다 조금씩 달라, 다음 줄이 저장한 날짜이거나 모양이 뚜렷할 때만 제목으로 본다
  const saved = SAVED.test(all[at + 1] || ''), head = (saved || /(?:님|명\))과 카카오톡 대화$/.test(all[at] || '')) && TITLE.exec(all[at] || '');
  const title = head ? (head[1] ?? head[2]).trim() : null;
  if (head) at += saved ? 2 : 1;

  const start = (i, o) => { cur = { line: i + 1, lineEnd: i + 1, parts: [o.text], ...o }; items.push(cur); };
  const underDay = (clockText) => ({
    time: clockText === null ? day : join(day, isoClock(clockText)),
    timeText: [dayText, clockText].filter((x) => x !== null).join(' | ') || null,
    timeFrom: 'heading',
  });
  // 모바일 날짜 줄은 메시지에 쓴 날짜와 모양이 같다. 날짜가 바뀌고 다음 머리글이 그 날짜일 때만 날짜 줄로 본다
  const isDayLine = (i) => {
    if (!DAY_LINE.test(all[i])) return false;
    const date = isoDate(all[i]);
    let n = i + 1;
    while (n < all.length && blank(all[n])) n++;
    const next = n < all.length && all[n].match(style.head);
    return !!next && date !== null && date !== lastDate && isoDate(next[1]) === date;
  };

  for (let i = at; i < all.length; i++) {
    const line = all[i], m = line.match(style.head);
    if (style.pc) {
      const d = line.match(PC_DATE);
      if (d) { day = isoDate(d[1]); dayText = d[1]; cur = null; continue; }
      if (m) { start(i, { ...underDay(m[2]), speaker: m[1], role: null, text: m[3] ?? '' }); continue; }
      if (isNotice(line)) { start(i, { ...underDay(null), speaker: null, role: 'system', text: line }); continue; }
    } else {
      if (m) {
        const [, stamp, sep, rest] = m, date = isoDate(stamp);
        const said = sep === ', ' && rest.match(/^(.+?) :(?: (.*))?$/s);
        start(i, { time: join(date, isoClock(stamp)), timeText: stamp, timeFrom: 'self', speaker: said ? said[1] : null, role: said ? null : 'system', text: said ? said[2] ?? '' : rest });
        lastDate = date;
        continue;
      }
      if (isDayLine(i)) { cur = null; continue; }
    }
    if (cur) { cur.parts.push(line); if (!blank(line)) cur.lineEnd = i + 1; if (cur.orphan && !blank(line)) unreadable++; continue; }
    if (blank(line)) continue;
    // 앞에 이어질 메시지가 없는 줄: 말한 사람을 정하지 않고 남긴다
    start(i, { ...(style.pc ? underDay(null) : { time: null, timeText: null, timeFrom: null }), speaker: null, role: null, text: line, orphan: true });
    unreadable++;
  }
  // 메시지 끝의 빈 줄은 다음 날짜 줄 앞의 간격과 구별되지 않으므로 뺀다
  for (const it of items) it.text = it.parts.slice(0, it.lineEnd - it.line + 1).join('\n');
  return { items, unreadable, title };
}
