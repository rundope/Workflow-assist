/* 원문의 날짜·시각 표기 → ISO. 없는 날짜나 시각이면 null. 시간대는 원문에 없으므로 붙이지 않는다. */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const two = (n) => String(n).padStart(2, '0');

export const CLOCK = String.raw`(?:(?:오전|오후)\s?\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}:\d{2}(?::\d{2})?(?:\s?[AP]M)?)`;
/* 날짜 표기 네 가지. 앞의 셋은 연·월·일 순서, 넷째는 영어(월 일, 연). */
export const DATES = {
  korean: String.raw`\d{4}년 \d{1,2}월 \d{1,2}일`,
  dotted: String.raw`\d{4}\. \d{1,2}\. \d{1,2}\.`,
  dashed: String.raw`\d{4}-\d{1,2}-\d{1,2}`,
  english: String.raw`[A-Z][a-z]{2,8} \d{1,2}, \d{4}`,
};

export function isoDate(s) {
  let y, m, d, p;
  if ((p = s.match(/(\d{4})(?:년 |\. |-)(\d{1,2})(?:월 |\. |-)(\d{1,2})/))) [y, m, d] = p.slice(1).map(Number);
  else if ((p = s.match(/([A-Z][a-z]{2,8}) (\d{1,2}), (\d{4})/))) [y, m, d] = [Number(p[3]), MONTHS.indexOf(p[1].slice(0, 3).toLowerCase()) + 1, Number(p[2])];
  else return null;
  const real = new Date(Date.UTC(y, m - 1, d));
  return y >= 1000 && real.getUTCMonth() === m - 1 && real.getUTCDate() === d ? `${y}-${two(m)}-${two(d)}` : null;
}

export function isoClock(s) {
  const p = s.match(/(오전|오후)?\s?(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s?([AP]M))?$/);
  if (!p) return null;
  const half = p[1] || p[5], min = Number(p[3]), sec = p[4];
  let h = Number(p[2]);
  if (half) { if (h > 12) return null; h = (h % 12) + (half === '오후' || half === 'PM' ? 12 : 0); }
  if (h > 23 || min > 59 || Number(sec || 0) > 59) return null;
  return `${two(h)}:${two(min)}${sec ? ':' + sec : ''}`;
}

export const join = (date, clock) => (date && clock ? `${date}T${clock}` : null);
