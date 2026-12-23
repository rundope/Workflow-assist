/* .csv 내보내기 (Date,User,Message). 따옴표 안의 줄바꿈과 "" 를 처리한다.
   따옴표가 맞지 않는 행은 다음 행의 시작까지로 끊어, 파일 나머지가 한 메시지로 합쳐지지 않게 한다. */
import { CLOCK, DATES, isoClock, isoDate, join } from './time.mjs';
import { isNotice } from './notice.mjs';

const HEADER = /^"?(?:Date"?,"?User"?,"?Message|날짜"?,"?사용자"?,"?메시지)"?$/i;
const STAMP = String.raw`(?:${DATES.dashed}|${DATES.dotted}) ${CLOCK}`;
const WHEN = new RegExp(`^${STAMP}$`);
const ROW = new RegExp(String.raw`\n(?="?(?:${STAMP})"?,|(?:"")?,(?:"")?,)`, 'g');
const DELETED = /^(?:삭제된 메시지입니다|메시지가 삭제되었습니다|This message was deleted|The message has been deleted)\.$/;
const firstLine = (text) => text.slice(0, (text.indexOf('\n') + 1 || text.length + 1) - 1);

export const isCsv = (text) => HEADER.test(firstLine(text).trim());

/* i에서 시작하는 한 행. 규칙에 맞는 세 칸이 아니면 null */
function strictRow(text, i) {
  const cells = [];
  for (;;) {
    let cell = '';
    if (text[i] === '"') {
      for (i++; ;) {
        const q = text.indexOf('"', i);
        if (q < 0) return null;
        cell += text.slice(i, q);
        if (text[q + 1] !== '"') { i = q + 1; break; }
        cell += '"'; i = q + 2;
      }
    } else {
      const from = i;
      while (i < text.length && text[i] !== ',' && text[i] !== '\n') i++;
      cell = text.slice(from, i);
    }
    cells.push(cell);
    if (i >= text.length || text[i] === '\n') return cells.length === 3 ? { cells, end: i } : null;
    if (text[i] !== ',' || cells.length === 3) return null;
    i++;
  }
}

const unquote = (s) => s.replace(/^"/, '').replace(/"$/, '').replace(/""/g, '"');
function looseRow(text, i) {
  ROW.lastIndex = i;
  const next = ROW.exec(text), end = next ? next.index : text.length;
  const raw = text.slice(i, end).replace(/\n+$/, '');
  const m = raw.match(/^("[^"\n]*"|[^,\n]*),("(?:[^"\n]|"")*"|[^,\n]*),(.*)$/s);
  return { cells: m ? m.slice(1).map(unquote) : [null, null, raw], end };
}

export function readCsv(text) {
  const items = [];
  let unreadable = 0, i = firstLine(text).length + 1, line = 2;
  while (i < text.length) {
    if (text[i] === '\n') { i++; line++; continue; }
    let row = strictRow(text, i);
    if (!row) { row = looseRow(text, i); unreadable++; }
    const [when, user, message] = row.cells;
    const used = text.slice(i, row.end).replace(/\n+$/, '').split('\n').length;
    const stamp = when && when.trim() ? when : null, ok = stamp !== null && WHEN.test(stamp);
    // "이름님이 들어왔습니다."는 사용자 칸에 그 이름이 있어도 안내 줄이다. 이름이 다르면 그 사람이 쓴 글로 둔다
    const notice = user ? message.startsWith(user + '님') && isNotice(message) : isNotice(message) || DELETED.test(message);
    items.push({
      time: ok ? join(isoDate(stamp), isoClock(stamp)) : null, timeText: stamp, timeFrom: 'self',
      speaker: notice || !user ? null : user, role: notice ? 'system' : null, text: message, line, lineEnd: line + used - 1,
    });
    line += text.slice(i, row.end).split('\n').length;
    i = row.end + 1;
  }
  return { items, unreadable };
}
