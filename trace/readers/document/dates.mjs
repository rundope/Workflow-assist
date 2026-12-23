/* 날짜 줄 해석. 원문 표기(text)는 그대로 돌려주고, 확실히 읽히는 날짜만 time에 ISO로 적는다.
   연도가 없는 날짜, 없는 날짜, 음력·연호, 기간, 일/월 순서를 알 수 없는 날짜는 time이 null이다. */
const NUM = '(?:\\d{1,4}|[〇零一二三四五六七八九十百千廿卅元正]+)';
const DAYNAME = '(?:초하루|초이틀|초사흘|초나흘|초닷새|초엿새|초이레|초여드레|초아흐레|초열흘|보름|그믐)';
const MON = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const WDE = '(?:Mon|Tue(?:s)?|Wed(?:nes)?|Thu(?:rs?)?|Fri|Sat(?:ur)?|Sun)(?:day)?';
const WDK = '(?:[월화수목금토일]요일|[월화수목금토]요(?=\\s*[)）\\]])|[月火水木金土日]曜日?)';
const WD = `(?:\\s*,?\\s*(?:[(（\\[]\\s*(?:${WDK}|[월화수목금토일月火水木金土日]|${WDE}\\.?)\\s*[)）\\]]|${WDK}|${WDE}\\b|(?<=\\s)[월화수목금토일](?=[\\s,.:]|$)))`;
const PRE = `(?:(?:${WDK}|${WDE}\\.?)\\s*,?\\s*)?`;
const re = (s) => new RegExp('^' + s, 'iu');

// 앞에서부터 맞는 것 하나를 쓴다. y·m·d는 읽을 수 있을 때만 채운다. alone = 줄 전체가 날짜일 때만 인정, weak = 문단 첫 줄일 때만 인정
const FORMS = [
  { re: re(`${PRE}(?<y>\\d{4})-(?<m>\\d{1,2})-(?<d>\\d{1,2})(?!\\d)`) },
  { re: re(`${PRE}(?<y>\\d{4})\\s*(?<sep>[./])\\s*(?<m>\\d{1,2})\\s*\\k<sep>\\s*(?<d>\\d{1,2})(?!\\d)\\.?`) },
  { re: re(`${PRE}(?:(?<era>(?:(?!${NUM})[가-힣㐀-鿿豈-﫿]){1,6}?)\\s*)?(?<y>${NUM}|원)\\s*[년年]\\s*(?<leap>윤|閏)?\\s*(?<m>${NUM})\\s*[월月]\\s*(?<d>${NUM})\\s*[일日]`) },
  { re: re(`${PRE}(?:(?<era>음력|음|陰曆|陰|양력|陽曆|[가-힣㐀-鿿]{2}[년年])\\s*)?(?:${NUM}\\s*[년年]\\s*)?(?:윤|閏)?\\s*(?:${NUM}|정|동짓|섣)\\s*[월月달]\\s*(?:초\\s*)?(?:${NUM}\\s*[일日]|${DAYNAME})`), no: true },
  { re: re(`(?:[가-힣㐀-鿿]{1,6}\\s*)?(?:${NUM}|원)\\s*[년年]\\s*${NUM}\\s*[월月](?!\\s*\\d)`), no: true, alone: true, weak: true },
  { re: re(`${PRE}(?<mon>${MON})\\.?\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?(?!\\d)(?:\\s*,?\\s+(?<y>\\d{4})(?!\\d))?`), en: true },
  { re: re(`${PRE}(?<d>\\d{1,2})(?:st|nd|rd|th)?\\s+(?<mon>${MON})\\b\\.?(?:\\s*,?\\s+(?<y>\\d{4})(?!\\d))?`), en: true },
  { re: re(`${WDE},?\\s+${MON}\\.?\\s+[\\w]{1,4}(?=\\s*\\.?\\s*(?:--|—|$))`), no: true }, // 숫자가 깨진 날짜 (December ll)
  { re: re(`\\d{1,2}/\\d{1,2}/\\d{4}(?!\\d)`), no: true },
  { re: re(`['’]?\\d{2}\\s*([-./])\\s*\\d{1,2}\\s*\\1\\s*\\d{1,2}(?!\\d)\\.?`), no: true, alone: true, weak: true },
  { re: re(`\\d{1,2}\\s*[./]\\s*\\d{1,2}\\.?(?=\\s*[(（]\\s*[월화수목금토일])`), no: true },
  { re: re(`(?<y>(?:19|20)\\d{2})(?<m>\\d{2})(?<d>\\d{2})(?!\\d)`), alone: true, weak: true, valid: true },
  { re: re(`${NUM}\\s*[일日]`), no: true, alone: true, weak: true, bare: true },
];
const TIME = re(`(?:T|\\s*,?\\s*)(?<ap>오전|오후|상오|하오|午前|午後|새벽|아침|낮|저녁|밤|[AP]\\.?M\\.?)?\\s*(?<h>\\d{1,2})(?:\\s*:\\s*(?<mi>\\d{2})(?!\\d)(?::(?<s>\\d{2})(?!\\d))?\\s*(?<ap2>[AP]\\.?M\\b\\.?)?(?<z>Z|[+-]\\d{2}:\\d{2})?|\\s*(?<ap3>[AP]\\.?M\\b\\.?)|\\s*시(?!간)(?:\\s*(?<mk>\\d{1,2})\\s*분)?)`);
const RANGE = /^\s*(?:~|∼|〜|～|–|—|-|부터|to\b)\s*/iu;
const SKY = '(?:맑음|맑고|맑다|흐림|흐리고|흐리다|비|눈|눈비|소나기|바람|구름(?:\\s*많음|\\s*조금)?|안개|갬|더움|추움|쾌청|晴|曇|雨|雪|風|sunny|cloudy|rainy?|snowy?|windy|foggy|clear|(?:영하|영상|기온)?\\s*-?\\d+(?:\\.\\d+)?\\s*(?:도|°C|℃))';
const WEATHER = new RegExp(`^[\\s,./(（\\[|-]*(?:(?:날씨|weather)\\s*[:：]?.{0,30}|${SKY}(?:(?:\\s*(?:[,/·]|후|및|뒤)\\s*|\\s+)${SKY})*[\\s.)）\\]]*)$`, 'iu');
const OPEN = /^[\s\[<〈《【(（■□◆◇▶▷●○◎★☆▪•·=~-]*/u;
// 한자 바로 뒤 괄호의 한글 독음: "四月二十五日(사월이십오일)". 글자 수가 비슷할 때만 독음으로 본다
const GLOSS = /([㐀-鿿豈-﫿]+)\(([가-힣]+)\)/gu;
export const unGloss = (s) => s.replace(GLOSS, (all, h, k) => (k.length >= h.length && k.length <= h.length + 2 ? h.padEnd(all.length) : all));
const SHUT = /^[\s\]>〉》】)）=~.,-]*$/u;
const LEAD = /^\s*\.?\s*(?:[:：|\]】]|—|–|--|-(?=\s))\s*\S/u;
const NOTED = /^([\s,.][^—:：\n]{0,28}?)(?:--|—)\s*\S/u; // "Saturday, December 24, Christmas Eve.--내용"
const LABEL = /^(?:회의\s*|개최\s*|모임\s*)?(?:일시|일자|날짜|日時)\s*[:：]\s*|^date(?:\s*(?:and|&|\/)\s*time)?\s*[:：]\s*/iu;

const HAN = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 元: 1, 正: 1 }, UNIT = { 十: 10, 百: 100, 千: 1000 };
export function num(s) {
  if (/^\d+$/.test(s)) return +s;
  if (!/^[〇零一二三四五六七八九十百千廿卅元正]+$/.test(s)) return NaN;
  if (!/[十百千廿卅]/.test(s)) return +[...s].map((c) => HAN[c]).join('');
  let n = 0, cur = 0;
  for (const c of s) {
    if (UNIT[c]) { n += (cur || 1) * UNIT[c]; cur = 0; }
    else if (c === '廿') n += 20; else if (c === '卅') n += 30;
    else cur = HAN[c];
  }
  return n + cur;
}
const pad = (n, w = 2) => String(n).padStart(w, '0');
function iso(y, m, d) {
  if (!(y >= 1000 && y < 2200)) return null; // 단기(4281년)처럼 서기가 아닌 연도는 바꾸지 않는다
  const x = new Date(Date.UTC(y, m - 1, d));
  return m >= 1 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? `${pad(y, 4)}-${pad(m)}-${pad(d)}` : null;
}
function clock(g) {
  const ap = (g.ap || g.ap2 || g.ap3 || '').replace(/\./g, '').toUpperCase(), noon = /^(오전|오후|상오|하오|午前|午後|AM|PM)$/.test(ap);
  let h = +g.h; const mi = +(g.mi ?? g.mk ?? 0), s = g.s;
  if (ap && !noon) return null;                        // "저녁 7시"는 몇 시인지 정해지지 않으므로 날짜까지만 쓴다
  if (!noon && g.mi == null && h <= 12) return null;   // 오전·오후 없는 "3시"도 같다
  if (noon) { if (h < 1 || h > 12) return null; h = (h % 12) + (/^(오후|하오|午後|PM)$/.test(ap) ? 12 : 0); }
  return h < 24 && mi < 60 && !(+s > 59) ? `T${pad(h)}:${pad(mi)}${s ? ':' + s : ''}${g.z || ''}` : null;
}

function matchDate(s) {
  for (const f of FORMS) {
    const m = f.re.exec(s);
    if (!m) continue;
    const g = m.groups || {};
    let day = null;
    if (!f.no && g.y) {
      const month = f.en ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(g.mon.slice(0, 3).toLowerCase()) / 3 + 1 : num(g.m);
      if (!g.leap && (!g.era || /^(서기|西紀|양력|陽曆)$/.test(g.era))) day = iso(num(g.y), month, num(g.d));
    }
    if (f.valid && !day) continue;
    return { f, len: m[0].length, day };
  }
  return null;
}

/** 줄 앞에 적힌 날짜. kind: line = 날짜만 있는 줄, lead = "날짜: 내용" 꼴, start = 날짜로 시작하지만 다른 글이 이어짐 */
export function readDate(raw) {
  const s = unGloss(raw.slice(0, 200).replace(/[_*]/g, ' '));               // 강조 표시는 자리만 남기고 지워서 원문 위치를 유지한다
  let at = OPEN.exec(s)[0].length;
  const label = LABEL.exec(s.slice(at));
  if (label) at += label[0].length;
  const m = matchDate(s.slice(at));
  if (!m || (m.f.bare && at > 0)) return null;
  let end = at + m.len, time = m.day, t;
  const eat = (r) => { const x = r.exec(s.slice(end)); if (x) end += x[0].length; return x; };
  eat(new RegExp('^' + WD, 'iu'));
  if ((t = eat(TIME))) { const c = clock(t.groups); if (time && c) time += c; }
  const r = RANGE.exec(s.slice(end));
  if (r) {
    const rest = s.slice(end + r[0].length), toDate = matchDate(rest), toTime = !toDate && t && TIME.exec(rest);
    if (toTime) { end += r[0].length + toTime[0].length; time = m.day; }                 // 시각 범위: 날짜까지만 맞다
    else if (toDate) { end += r[0].length + toDate.len; time = null; eat(new RegExp('^' + WD, 'iu')); }  // 여러 날: 하루로 정할 수 없다
  }
  const rest = s.slice(end), noted = NOTED.exec(rest);
  if (noted && /\d/.test(noted[1])) time = null; // "July 20, Friday 21.--"처럼 다른 날짜가 더 적혀 있을 수 있다
  const gloss = /^\([가-힣]+\)/.exec(raw.slice(end));
  if (gloss && !s.slice(end, end + gloss[0].length).trim()) end += gloss[0].length; // 원문 표기에는 독음도 남긴다
  const text = raw.slice(at, end).trim();
  const kind = raw.length <= 200 && (SHUT.test(rest) || WEATHER.test(rest)) ? 'line' : !label && (LEAD.test(rest) || noted) ? 'lead' : 'start';
  if (kind !== 'line' && (m.f.alone || label)) return null;
  return { kind, time, text, weak: !!m.f.weak || (!!m.f.en && !m.day) };
}

/** 제목에 적힌 날짜: 날짜로 시작하거나, 끝에 연도까지 적힌 날짜가 있을 때 */
export function readTitleDate(raw) {
  const d = readDate(raw);
  if (d) return d;
  const m = /[\s(（\[]((?:\d{4}\s*년|\d{4}\s*[-./]).*)$/u.exec(raw), e = m && readDate(m[1]);
  return e && e.kind === 'line' ? e : null;
}
