/* 공통 양식 → Sheet 표. Exmap이 읽는 열 이름을 쓴다. 브라우저에서 그대로 동작한다. */
import { LEVELS } from './bundle.mjs';

const where = ({ time, where: w }) => [w.partTitle || w.file, w.page && `${w.page}쪽`, w.line && (w.line === w.lineEnd ? `${w.line}줄` : `${w.line}~${w.lineEnd}줄`), time && time.slice(0, 16).replace('T', ' ') + (/T.*(?:Z|[+-]00:00)$/.test(time) ? ' UTC' : '')].filter(Boolean).join(' ');
const cellTag = (s) => '#' + s.replace(/\s*[,;|·]+\s*/g, '/').replace(/#/g, '').trim(); // Exmap이 태그를 나누는 글자는 /로 바꾼다
const one = (s) => s.replace(/\s*;\s*/g, ', '); // ;은 여러 값을 나누는 글자로 쓴다

/** @returns {{ name: string, rows: string[][] }[]} 시트 두 개: 묶음 목록, 확인 필요 */
export function toSheets(doc) {
  const names = LEVELS[doc.kind], groups = [...new Set(doc.bundles.flatMap((b) => b.tags.map((t) => t.group)))];
  // 같은 이름이 두 열에 있으면 Exmap이 하나로 합치므로 뒤쪽 열의 이름에 열 이름을 붙인다
  const owner = new Map(), tag = (col, v) => { const t = cellTag(v); if (!owner.has(t)) owner.set(t, col); return owner.get(t) === col ? t : `${t} (${col.replace(/\s*[,;|·]+\s*/g, '/')})`; };
  for (const [i, k] of ['level1', 'level2', 'level3'].entries()) for (const b of doc.bundles) if (b[k]) tag(names[i], b[k]);
  const rows = doc.bundles.map((b) => [
    b.id, ...['level1', 'level2', 'level3'].map((k, i) => (b[k] ? tag(names[i], b[k]) : '')), b.summary,
    b.date ? (b.date.start === b.date.end ? b.date.start : `${b.date.start} ~ ${b.date.end}`) : '',
    b.links.map((l) => l.from).join('; '), b.links.map((l) => l.relation).join('; '), b.links.map((l) => one(l.reason.trim()) || '(확인 필요)').join('; '),
    [...new Set(b.sources.map((s) => one(where(s))))].join('; '), b.needsCheck.map(one).join('; '),
    ...groups.map((g) => b.tags.filter((t) => t.group === g).map((t) => tag(g, t.name)).join(', ')),
  ]);
  const by = (c) => c.bundles.join(', ') || '전체';
  return [
    { name: `묶음 목록${doc.status === '초안' ? ' (초안)' : ''}`, rows: [['묶음 ID', ...names, '요약', '날짜', '선행 묶음', '관계 종류', '연결 근거', '원문 위치', '확인 필요', ...groups], ...rows] },
    { name: '확인할 점', rows: [['해당 묶음', '확인할 점', '찾은 곳'], ...doc.checks.map((c) => [by(c), c.message, c.code === 'ai' ? 'AI' : '자동 검사'])] },
  ];
}
/** 엑셀이 수식으로 읽을 수 있는 칸은 앞에 '를 붙인다 */
export const toCsv = (rows) => '\uFEFF' + rows.map((r) => r.map((v) => { const s = /^[=+\-@]/.test(v) ? "'" + v : v; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';
