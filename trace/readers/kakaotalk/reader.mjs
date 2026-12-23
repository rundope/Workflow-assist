/* 읽는 부분: 카카오톡 대화 내보내기. 규격은 trace/README.md, 형식별 처리와 확인하지 못한 점은 이 폴더의 README.md. */
import { decode } from './decode.mjs';
import { findStyle, readText } from './text.mjs';
import { isCsv, readCsv } from './csv.mjs';

const open = (file) => {
  if (!/\.(txt|csv)$/i.test(file.name)) return null;
  const { text, broken } = decode(file.bytes);
  if (isCsv(text)) return { name: file.name, broken, read: () => readCsv(text) };
  const style = findStyle(text);
  return style ? { name: file.name, broken, read: () => readText(text, style) } : null;
};

const MESSAGES = {
  'time-unreadable': '날짜나 시간을 읽을 수 없어 time을 비운 항목',
  'line-unreadable': '형식을 알 수 없거나 글자·따옴표가 깨진 줄 (읽은 만큼 항목에 남김)',
  'junk-skipped': '내용이 비어 있어 항목으로 만들지 않은 메시지',
};

export default {
  id: 'kakaotalk',
  ready: true,
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {boolean} 이 형식이 맞는지 */
  detect(files) {
    return files.some((f) => { try { return open(f) !== null; } catch { return false; } });
  },
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {Promise<object>} 공통 목록 (schema/records.schema.json) */
  async read(files) {
    const chats = files.map(open).filter(Boolean);
    if (!chats.length) throw new Error('카카오톡 대화 내보내기 파일을 찾지 못했습니다');
    const records = [], count = { 'time-unreadable': 0, 'line-unreadable': 0, 'junk-skipped': 0 };
    for (const chat of chats) {
      const { items, unreadable, title = null } = chat.read();
      count['line-unreadable'] += unreadable + chat.broken;
      for (const it of items) {
        if (!it.text.trim()) { count['junk-skipped']++; continue; }
        if (it.time === null && it.timeText !== null) count['time-unreadable']++;
        records.push({
          id: 'r' + (records.length + 1),
          time: it.time, timeText: it.timeText, timeFrom: it.time === null ? null : it.timeFrom,
          speaker: it.speaker, role: it.role, text: it.text, heading: null, attachments: [],
          where: { file: chat.name, part: null, partTitle: title, item: null, page: null, line: it.line, lineEnd: it.lineEnd },
        });
      }
    }
    const warnings = Object.keys(count).filter((c) => count[c]).map((code) => ({ code, count: count[code], message: MESSAGES[code] }));
    return { format: 'trace-records', version: 1, source: { reader: 'kakaotalk', files: chats.map((c) => c.name) }, records, warnings };
  },
};
