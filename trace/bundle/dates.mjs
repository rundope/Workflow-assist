/* 날짜 줄 → 달력 날짜. 읽는 부분이 비워 둔 날짜(연호, 단기, 연도 없는 날짜)를 여기서 정하고, 정한 방법과 어긋난 점을 남긴다.
   원문은 고치지 않는다. 연도는 바로 앞 날짜와 가장 가까운 해로 계산하고, 앞 날짜가 없으면 사용자가 정한 시작 날짜(startDate)만 쓴다. */
import { num, unGloss } from '../readers/document/dates.mjs';

const N = '(\\d{1,4}|[〇零一二三四五六七八九十百千廿卅元正]+)', DAY = 864e5, WEEK = '일월화수목금토', HANWEEK = '日月火水木金土', EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';
// 서기 = 연호의 해 + 차이 (昭和二年 = 1927, 단기 4281년 = 1948)
const ERA = [[/^(단기|檀紀|단군기원)$/, -2333], [/^(昭和|소화)$/, 1925], [/^(大正|대정)$/, 1911], [/^(明治|메이지|명치)$/, 1867], [/^(서기|西紀|양력|陽曆)$/, 0]];

/** 날짜 줄에서 연·월·일·요일을 꺼낸다. 읽을 수 없으면 null */
export function parts(raw) {
  const s = unGloss(raw.replace(/[_*]/g, ' ')).trim();
  const wk = /([월화수목금토일])요/.exec(s)?.[1] || /([月火水木金土日])曜/.exec(s)?.[1] || /[(（\[]\s*([월화수목금토일月火水木金土日])\s*[)）\]]/.exec(s)?.[1];
  const wen = /(?:^|[^a-z])(sun|mon|tue|wed|thu|fri|sat)[a-z]*/i.exec(s)?.[1];
  const weekday = wk ? Math.max(WEEK.indexOf(wk), HANWEEK.indexOf(wk)) : wen ? EN.indexOf(wen.toLowerCase()) : null;
  let m, y = null, mo, d, era = false;
  if ((m = /(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})(?!\d)/.exec(s))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = new RegExp(`(?:([가-힣㐀-鿿]{2,4}?)\\s*)?${N}\\s*[년年]\\s*(윤|閏)?\\s*${N}\\s*[월月]\\s*${N}\\s*[일日]`, 'u').exec(s))) {
    if (m[3] || /음력|陰/.test(s)) return null;
    const e = m[1] ? ERA.find(([re]) => re.test(m[1])) : [null, 0];
    if (!e) return null;
    [y, mo, d, era] = [num(m[2]) + e[1], num(m[4]), num(m[5]), e[1] !== 0];
  } else if ((m = new RegExp(`${N}\\s*[월月]\\s*${N}\\s*[일日]`, 'u').exec(s))) { if (/음력|陰|윤|閏/.test(s)) return null; [mo, d] = [num(m[1]), num(m[2])]; }
  else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?!\d)(?:\s*,?\s+(\d{4})(?!\d))?/i.exec(s))) [mo, d, y] = [MONTHS.indexOf(m[1].toLowerCase()) / 3 + 1, +m[2], m[3] ? +m[3] : null];
  else if ((m = /(?<!\d)(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s*,?\s+(\d{4})(?!\d))?/i.exec(s))) [mo, d, y] = [MONTHS.indexOf(m[2].toLowerCase()) / 3 + 1, +m[1], m[3] ? +m[3] : null];
  else return null;
  return { y, mo, d, weekday, era };
}
const iso = (y, mo, d) => { const x = new Date(Date.UTC(y, mo - 1, d)); return y >= 1000 && y < 2200 && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; };
export const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const weekdayOf = (day) => WEEK[new Date(day).getUTCDay()] + '요일';

/** 항목마다 날짜를 정한다. @returns {{ dayOf: Map<string, string>, checks: object[] }} checks = [{ code, message, records }] */
export function resolveDays(records, { startDate = null, utcOffset = null } = {}) {
  const dayOf = new Map(), checks = [], prevOf = new Map(), computed = [], utc = [];
  const shift = utcOffset ? (utcOffset[0] === '-' ? -1 : 1) * (+utcOffset.slice(1, 3) * 60 + +utcOffset.slice(4, 6)) * 6e4 : 0;
  // 같은 날짜 줄에 딸린 항목을 하나로 모은다. 날짜 줄은 항목 자체로 있거나(heading) 문단 앞에 붙어 있다(self)
  const runs = [];
  for (const r of records) {
    const key = r.where.file + '\0' + (r.where.part || ''), last = runs.at(-1);
    if (last && last.key === key && last.text === r.timeText && last.time === r.time && !(r.timeFrom === 'self' && r.heading !== null)) last.ids.push(r.id);
    else runs.push({ key, text: r.timeText, time: r.time, ids: [r.id] });
  }
  for (const run of runs) {
    if (!run.text) continue;
    const add = (code, message) => checks.push({ code, message, records: run.ids }), prev = prevOf.get(run.key), chat = /^\d{4}-\d{2}-\d{2}T/.test(run.text) || /^\d+(\.\d+)?$/.test(run.text);
    const p = chat ? null : parts(run.text);
    let day = run.time ? run.time.slice(0, 10) : null;
    if (/(?:Z|[+-]00:00)$/.test(run.time || '')) { if (utcOffset) day = new Date(Date.parse(run.time) + shift).toISOString().slice(0, 10); else utc.push(...run.ids); }
    if (!day && p) {
      if (p.y !== null) { day = iso(p.y, p.mo, p.d); if (!day) add('date-unreadable', `"${run.text}"은 달력에 없는 날짜임`); }
      else {
        const near = prev || startDate;
        if (!near) add('date-year', `"${run.text}"에 연도가 없어 날짜를 정하지 못함`);
        else {
          const y = +near.slice(0, 4), can = [y - 1, y, y + 1].map((k) => iso(k, p.mo, p.d)).filter(Boolean).sort((a, b) => Math.abs(days(near, a)) - Math.abs(days(near, b)));
          day = can[0] || null;
          if (day) computed.push(run); else add('date-unreadable', `"${run.text}"은 달력에 없는 날짜임`);
        }
      }
    } else if (!day) add('date-unreadable', `"${run.text}"을 날짜로 읽지 못함`);
    if (!day) continue;
    run.ids.forEach((id) => dayOf.set(id, day));
    if (p && p.weekday !== null && new Date(day).getUTCDay() !== p.weekday) add('weekday', `${day}의 요일이 (${WEEK[p.weekday]})${/[목금]/.test(WEEK[p.weekday]) ? '으로' : '로'} 적혀 있으나 달력으로는 ${weekdayOf(day)}임`);
    if (prev && day < prev) add('date-order', `앞의 날짜 ${prev}보다 이른 ${day}("${run.text}")이 뒤에 나옴`);
    prevOf.set(run.key, day);
  }
  if (computed.length) checks.push({ code: 'date-computed', message: `연도가 적히지 않은 날짜 줄 ${computed.length}개는 앞 날짜와 가장 가까운 해로 계산함 (첫 줄: "${computed[0].text}" → ${dayOf.get(computed[0].ids[0])})`, records: [] });
  if (utc.length) checks.push({ code: 'date-utc', message: `시간이 UTC로 적힌 항목 ${utc.length}개의 날짜를 그대로 씀. 한국 시간으로는 하루 다를 수 있음(기준의 utcOffset을 정하면 바꿈)`, records: [] });
  return { dayOf, checks };
}
