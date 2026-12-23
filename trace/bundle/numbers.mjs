/* 한 줄 안에서 스스로 맞춰 볼 수 있는 숫자만 검사한다: "A × B = C", "A + B = C", "A씩 N개 … 총 C", "이름 n, 이름 n, 합계 C".
   뜻을 알아야 하는 숫자(여러 문단에 흩어진 값, 평균)는 AI가 규칙에 따라 적는다. */
import { josa } from './josa.mjs';

const NUM = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)', val = (s) => Number(s.replace(/,/g, '')), dec = (s) => (s.split('.')[1] || '').length;
const UNIT = '([a-zA-Zµμ°℃%Å]+(?:\\/[a-zA-Zµμ]+)?|표|명|인|원|개|장|마리)?', show = (n) => String(+n.toFixed(6));
// 단위가 바뀌는 식(500 µL + 1 mL = 1.5 mL)과 천·만이 붙은 수는 숫자만으로 맞춰 볼 수 없으므로 건너뛴다
const unitOf = (s) => (/^\s*([a-zA-Zµμ°℃%Å]+(?:\/[a-zA-Zµμ]+)?|[백천만억조])/.exec(s)?.[1] || '').replace(/μ/g, 'µ');
function converts(op, units, total) {
  if ([...units, total].some((u) => /[백천만억조]/.test(u))) return true;
  const known = units.filter(Boolean);
  if (op === '+') return new Set([...known, total].filter(Boolean)).size > 1;
  if (!total || !known.length) return false;
  const per = known.find((u) => u.includes('/')); // 10 ng/µL × 5 µL = 50 ng
  if (per && per !== total) { const [a, b] = per.split('/'); return a !== total || known.some((u) => u !== per && u !== b); }
  return !known.includes(total);
}
const differs = (got, text) => Math.abs(got - val(text)) > 0.5 * 10 ** -dec(text) + 1e-9;

export function numberChecks(text) {
  const out = [];
  for (const line of text.split('\n')) {
    for (const m of line.matchAll(new RegExp(`(?<![\\d.,])${NUM}\\s*${UNIT}((?:\\s*[+×xX*]\\s*${NUM}\\s*(?:[a-zA-Zµμ]+|[가-힣]{1,2})?)+)\\s*=\\s*(?:총\\s*)?${NUM}(?![\\d.,]*\\d)(?!\\s*[+×xX*/\\-]\\s*\\d)`, 'gu'))) {
      const rest = [...m[3].matchAll(new RegExp(`([+×xX*])\\s*${NUM}`, 'gu'))], ops = new Set(rest.map((r) => (r[1] === '+' ? '+' : '×')));
      if (ops.size !== 1) continue; // 더하기와 곱하기가 섞인 식은 건너뛴다
      const op = [...ops][0], got = rest.reduce((a, r) => (op === '+' ? a + val(r[2]) : a * val(r[2])), val(m[1])), total = m.at(-1);
      if (converts(op, [unitOf(line.slice(m.index + m[1].length)), ...rest.map((r) => unitOf(m[3].slice(r.index + r[0].length)))], unitOf(line.slice(m.index + m[0].length)))) continue;
      if (differs(got, total)) out.push(`${[m[1], ...rest.map((r) => r[2])].join(` ${op} `)} = ${show(got)}인데 원문에는 ${josa(total, '으로', '로')} 적혀 있음`);
    }
    for (const m of line.matchAll(new RegExp(`(?<![\\d.,])${NUM}\\s*([a-zA-Zµμ]+|원|명|개|장)\\s*씩[^\\d\\n]{0,20}?(?<![\\d.,])(\\d+)\\s*(?:개|번|회|명|장|곳|마리|tube|well|vial)[^\\d\\n]{0,24}?(?:총|합계|모두|전부)\\s*${NUM}\\s*([a-zA-Zµμ]+|원|명|개|장)`, 'gu'))) {
      const got = val(m[1]) * val(m[3]);
      if (m[2].replace('μ', 'µ') === m[5].replace('μ', 'µ') && differs(got, m[4])) out.push(`${m[1]} ${m[2]} × ${m[3]} = ${show(got)} ${m[2]}인데 원문에는 총 ${m[4]} ${m[5]}로 적혀 있음`);
    }
    // 앞에서부터 "이름 수" 꼴이 이어지다가 합계가 나오는 목록 (예: 투표 결과)
    const cells = line.split(/\s*,\s+/), at = cells.findIndex((c) => /^(?:합계|총계|계|total)\s*[:：]?\s*\d/i.test(c.trim()));
    if (at >= 2) {
      const vals = cells.slice(0, at).map((c) => new RegExp(`^[^\\d]*?\\S\\s+${NUM}\\s*(?:표|명|인|개|원|점)?$`, 'u').exec(c.trim())?.[1]), total = new RegExp(NUM).exec(cells[at])[1];
      if (vals.every(Boolean)) { const got = vals.reduce((a, v) => a + val(v), 0); if (differs(got, total)) out.push(`${vals.join(' + ')} = ${show(got)}인데 원문에는 합계 ${josa(total, '으로', '로')} 적혀 있음`); }
    }
  }
  return out;
}
