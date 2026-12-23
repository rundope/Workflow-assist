/* 말한 사람 찾기. 표시가 분명할 때만 이름을 돌려주고, 아니면 null이다("목적: …", "결과: …"를 사람으로 읽지 않기 위해).
   인정하는 표시: (1) ○의장 이름  (2) 참석자 줄에 적힌 이름  (3) 직함·호칭이 붙은 이름표  (4) 같은 구간에서 주고받는 한글 성명 */
const SUR = '(?:남궁|황보|제갈|사공|선우|독고|[김이박최정강조윤장임한오서신권황안송류유홍전고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석설마길연위표명기반왕금옥육인맹남탁국어은편용예경봉사부가복태목형두감음빈동온호범좌팽승간상시갈단견당]|[金李朴崔鄭姜趙曺尹張林任韓吳徐申權黃安宋柳劉洪全高文梁孫裵白許南沈盧河郭成車朱禹具閔陳池嚴蔡元千方孔玄咸卞廉呂秋都蘇石薛馬吉延魏表明奇潘王琴玉陸印孟卓李])';
const NAME3 = `(?:${SUR}[가-힣㐀-鿿豈-﫿]{2})`, NAME = `(?:${SUR}[가-힣㐀-鿿豈-﫿]{1,3})`;
const ROLE = '(?:임시의장|부의장|의장|부위원장|위원장|위원|의원|사회자|사회|진행자|진행|서기관|서기|간사|총무|발표자|토론자|질문자|답변자|면담자|면접관|연구원|연구소장|소장|부장|차장|과장|대리|주임|팀장|실장|본부장|센터장|원장|교수|박사|선생|대표이사|대표|이사장|이사|부회장|회장|사장|사무총장|사무국장|국장|장관|차관|총리|변호사|학생|議長|臨時議長|副議長|委員長|委員|議員|長官)';
const ALONE = /^(?:임시의장|부의장|의장|부위원장|위원장|사회자|진행자|서기|간사|총무|발표자|토론자|질문자|답변자|면담자|면접관|팀장|교수|議長|臨時議長|副議長|委員長|chair(?:man|woman|person)?|moderator|facilitator|host|interviewer|interviewee|secretary)님?$/iu;
const NUMBERED = /^(?:참석자|참가자|화자|발언자|speaker|participant)\s*\d{1,2}$/iu;
const TITLED = new RegExp(`^(?:${ROLE}\\s+${NAME}|${NAME}\\s*${ROLE}|${SUR}\\s*${ROLE}|[가-힣]{2,4}\\s+${ROLE})님?$|^${NAME}\\s*(?:님|씨)$|^(?:Dr|Mr|Mrs|Ms|Prof)\\.?\\s+[A-Z][\\p{L}'’-]+(?:\\s+[A-Z][\\p{L}'’-]+)?$`, 'u');
// 성씨로 시작하는 석 자라서 이름처럼 보이는 낱말
const NOTNAME = /^(?:.*(?:사항|방법|결과|조건|시간|장소|비용|내용|이유|문제|처리|이동상|고정상|정량|정성|농도|온도|기간|기준|안건|계획|목표|목적|주의점|유의점|차이점|공통점|장단점|문제점|개선점|제한점|한계점|재료|장비|시료|시약|용매|용량|단위|번호|제목|주제|주소|전화|날씨|글씨|솜씨|공사장|회의장|성명서|신청서|보고서|명세서|연락처|구입처|예산안|지원금|회비|현황|정리|기타|할일|준비물|소요량|투입량|주문량|반응식|방정식|대조군|실험군|유효성|안전성|재현성|안정성|전반부|후반부))$/u;
const LABELED = /^\s*(?:[-*•·]\s+)?(?:\*\*|__)?([^\s:：*_][^:：*_\n]{0,29}?)(?:\*\*|__)?\s*[:：](?!\/\/)(?:\*\*|__)?(?:\s+|(?=[^\s\d])|$)(.*)$/su;
export const MARK = /^\s*[○◯〇●◎]\s*(?![○◯〇●◎])/u;
const ROLL = /^[\s○●■□▪•·*_-]*(?:참석자?|참석\s*인원|출석자?|참가자|참여자|발언자|대화자|attendees?|participants?|present|speakers?)[*_]*\s*(?:[(（][^)）]*[)）])?\s*[:：][*_]*\s*(.*)$/iu;

const bare = (s) => s.replace(/[(（\[][^)）\]]*[)）\]]/gu, ' ').replace(/\s+/g, ' ').trim();
const core = (s) => { // 직함과 괄호를 뺀 이름
  const b = bare(s).replace(new RegExp(`^${ROLE}\\s+(?=\\S{2})`, 'u'), '');
  return b.replace(new RegExp(`^(${NAME3}|.+\\s)\\s*${ROLE}님?$`, 'u'), '$1').replace(/^(.{2,})\s*(?:님|씨)$/u, '$1').trim();
};
const isName3 = (s) => new RegExp(`^${NAME3}$`, 'u').test(s) && !NOTNAME.test(s) && !new RegExp(`^${ROLE}$`, 'u').test(s);
const titled = (s) => !NOTNAME.test(s) && (ALONE.test(s) || NUMBERED.test(s) || TITLED.test(s));
const nameList = (s) => new RegExp(`^${SUR}[가-힣]{1,2}(?:\\s*[,、·]\\s*${SUR}[가-힣]{1,2})*(?:\\s*${ROLE})?\\.?$`, 'u').test(bare(s));

/** "이름표: 내용" 꼴이면 { label, body } */
export const labelOf = (line) => { const m = LABELED.exec(line); return m && !/^[\d\s.]+$/.test(m[1]) ? { label: m[1].trim(), body: m[2] } : null; };

/** 구간(제목·날짜 줄 사이)별 줄을 먼저 훑어, 이 파일에서 누구를 말한 사람으로 볼지 정한다. */
export function findSpeakers(sections) {
  const roll = new Set(), talk = new Set();
  const add = (s) => {
    const n = core(s.replace(/^[\s\-*•·○●]+/u, '').replace(/\s*(?:외|등|총)?\s*\d+\s*(?:명|인).*$/u, ''));
    if (n && n.length <= 30 && !/[:：.?!]\s*$/.test(n) && !/^\d/.test(n)) { roll.add(n); const p = n.split(' '); if (/^[A-Z][\p{L}'’-]+$/u.test(p[0])) roll.add(p[0]); if (isName3(n)) roll.add(n.slice(1)); }
  };
  for (const lines of sections) lines.forEach((l, i) => {
    const m = ROLL.exec(l);
    if (!m) return;
    if (!m[1].trim()) { for (let k = i + 1; k < lines.length && /^\s*[-*•·]\s+\S/u.test(lines[k]); k++) if (!labelOf(lines[k])) add(lines[k]); return; }
    let parts = m[1].split(/[,，、;/·]|\s+and\s+/u);
    if (parts.length === 1 && bare(m[1]).split(' ').every((x) => isName3(x))) parts = bare(m[1]).split(' ');
    parts.forEach(add);
  });
  for (const lines of sections) { // 갑 → 을 → 갑으로 되돌아오면 대화로 본다
    const seq = lines.map(labelOf).filter(Boolean).map((x) => core(x.label)).filter(isName3);
    if (seq.some((n, i) => { const j = seq.indexOf(n); return j < i && seq.slice(j, i).some((x) => x !== n); })) seq.forEach((n) => talk.add(n));
  }
  // "○이름 의원" 꼴이 여러 번 나오는 회의록에서는, 성명 목록에 없는 이름과 직함 앞에 기관 이름이 붙은 꼴도 말한 사람으로 본다
  const minutes = sections.flat().filter((l) => { const m = MARK.exec(l); return m && new RegExp(`^(?:${ROLE}\\s+${NAME3}|${NAME3}\\s*${ROLE})\\s`, 'u').test(l.slice(m[0].length)); }).length >= 3;
  const inMinutes = new RegExp(`^((?:[가-힣]{2,14})?${ROLE}\\s+[가-힣]{2,4}|[가-힣]{2,4}\\s+${ROLE})(?:\\s+|$)(.*)$`, 'su');
  /** 이 줄에서 말이 시작되면 { speaker, body } */
  return (line) => {
    const mark = MARK.exec(line);
    if (mark) {
      const s = line.slice(mark[0].length);
      const m = new RegExp(`^(${ROLE}\\s*[(（]\\s*${NAME}\\s*[)）]|${ROLE}\\s+${NAME3}|${NAME3}\\s*${ROLE})(?:\\s*[:：]\\s*|\\s+|$)(.*)$`, 'su').exec(s)
        || new RegExp(`^(${ROLE}\\s+${NAME}|${NAME}\\s+${ROLE}|${ROLE})(?:\\s*[:：]\\s*|\\s{2,}|$)(.*)$`, 'su').exec(s)
        || (minutes && inMinutes.exec(s));
      if (m && !m[1].split(/[\s(（)）]+/).some((w) => NOTNAME.test(w)) && !(m[2] && nameList(m[2]))) return { speaker: m[1].trim(), body: m[2] };
    }
    const x = labelOf(mark ? line.slice(mark[0].length) : line);
    if (!x || ROLL.test(line)) return null;
    const b = bare(x.label), c = core(x.label), listed = roll.has(c) || roll.has(b) || talk.has(c);
    if (!listed && !titled(b)) return null;
    if (!listed && nameList(x.body)) return null; // "의장: 김가상"은 발언이 아니라 칸이다
    return { speaker: x.label, body: x.body };
  };
}
