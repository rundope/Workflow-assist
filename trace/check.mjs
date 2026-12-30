#!/usr/bin/env node
/* 시험. node trace/check.mjs          → 규격, 예시, 만들어진 읽는 부분 모두
         node trace/check.mjs claude   → 그 읽는 부분만 (아직 ready가 아니면 실패)
   예시 하나 = readers/<이름>/samples/<예시>/ 폴더: 입력 파일들 + expected.json(정답). 읽지 않아야 할 파일도 함께 넣을 수 있다. 폴더를 더하면 시험도 늘어난다. */
import { readdir, readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { READERS } from './readers/index.mjs';
import { checkRecords, checkBundles, checkCriteria, checkDraft } from './lib/validate.mjs';
import { buildBundles, requestText } from './bundle/bundle.mjs';
import { resolveDays } from './bundle/dates.mjs';
import { numberChecks } from './bundle/numbers.mjs';
import { toCsv, toSheets } from './bundle/sheet.mjs';
import { loadSchemas } from './lib/schemas.mjs';
import { unzip } from './lib/unzip.mjs';

const only = process.argv[2], here = new URL('./', import.meta.url), docs = await loadSchemas();
let fail = 0;
const say = (name, bad) => { console.log(`${bad.length ? '실패' : '통과'}  ${name}`); bad.slice(0, 8).forEach((b) => console.log('      ' + b)); if (bad.length) fail++; };
const json = async (u) => JSON.parse(await readFile(u, 'utf8'));
const list = async (u) => (await readdir(u, { withFileTypes: true })).filter((e) => !e.name.startsWith('.'));
const tally = (ws) => JSON.stringify(ws.map((w) => w.code + ':' + w.count).sort());

const walk = async (u) => (await Promise.all((await list(u)).map((e) => e.isDirectory() ? (e.name === 'samples' ? [] : walk(new URL(e.name + '/', u))) : /\.m?js$/.test(e.name) ? [new URL(e.name, u)] : []))).flat();
async function browserOnly(dir) {
  const bad = [];
  for (const f of await walk(dir)) {
    const m = (await readFile(f, 'utf8')).match(/from\s*['"](?!\.)[^'"]*['"]|import\s*\(|require\s*\(|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|\bBuffer\b|\bprocess\./);
    if (m) bad.push(`${f.pathname.split('/').pop()}: 브라우저에서 그대로 쓸 수 없거나 밖으로 요청하는 코드 "${m[0]}"`);
  }
  return bad;
}
if (only && !READERS.some((r) => r.id === only)) { console.error('없는 이름: ' + only); process.exit(1); }
for (const r of READERS.filter((x) => !only || x.id === only)) {
  const dir = new URL(`readers/${r.id}/`, here);
  say(`${r.id} 코드 규칙`, await browserOnly(dir));
  for (const c of (await list(new URL('samples/', dir))).filter((e) => e.isDirectory())) {
    const at = new URL(`samples/${c.name}/`, dir), want = await json(new URL('expected.json', at));
    say(`${r.id}/${c.name} 정답의 규격`, checkRecords(want, docs));
    if (!r.ready) continue;
    // 정답의 파일을 먼저, 폴더에 함께 있는 읽지 않아야 할 파일을 그 뒤에 넘긴다
    const names = [...want.source.files, ...(await list(at)).map((e) => e.name).filter((n) => n !== 'expected.json' && !want.source.files.includes(n)).sort()], files = [];
    for (const n of names) files.push({ name: n, bytes: new Uint8Array(await readFile(new URL(encodeURIComponent(n), at))) });
    const diff = [];
    try {
      const hits = READERS.filter((x) => x.ready && x.detect(files))[0];
      if (hits !== r) diff.push(`자동 인식이 ${hits ? hits.id : '아무것도 아님'}으로 나옴`);
      const got = await r.read(files);
      diff.push(...checkRecords(got, docs));
      if (got.records?.length !== want.records.length) diff.push(`항목 ${want.records.length}개여야 하는데 ${got.records?.length}개`);
      want.records.forEach((w, i) => { for (const k of Object.keys(w)) if (!isDeepStrictEqual(got.records?.[i]?.[k], w[k])) diff.push(`${w.id}.${k}: 정답 ${JSON.stringify(w[k])} / 결과 ${JSON.stringify(got.records?.[i]?.[k])}`); });
      if (tally(got.warnings || []) !== tally(want.warnings)) diff.push(`알림: 정답 ${tally(want.warnings)} / 결과 ${tally(got.warnings || [])}`);
    } catch (e) { diff.push(e.message); }
    say(`${r.id}/${c.name} 읽기`, diff);
  }
  if (!r.ready) { console.log(`없음  ${r.id} 읽는 부분은 아직 만들지 않음`); if (only) fail++; }
}
if (!only) {
  say('묶음 정리 코드 규칙', await browserOnly(new URL('bundle/', here)));
  const at = new URL('samples/lab-note/', here), want = await json(new URL('expected-bundles.json', at)), criteria = await json(new URL('criteria.json', at)), draft = await json(new URL('draft.json', at));
  say('실험노트 예시의 규격 (기준, 초안, 묶음 정답)', [...checkCriteria(criteria, docs), ...checkDraft(draft, docs), ...checkBundles(want, docs)]);
  const list = await READERS.find((r) => r.id === 'document').read([{ name: 'note.md', bytes: new Uint8Array(await readFile(new URL('note.md', at))) }]);
  const same = (name, got, right) => say(name, isDeepStrictEqual(got, right) ? [] : [`정답 ${JSON.stringify(right)}`, `결과 ${JSON.stringify(got)}`]);
  const threw = (f) => { try { f(); return false; } catch { return true; } };
  const { errors, doc } = buildBundles(draft, list, criteria);
  say('실험노트 예시 묶음 만들기', errors.length ? errors : want.bundles.flatMap((w, i) => Object.keys(w).filter((k) => !isDeepStrictEqual(doc.bundles[i][k], w[k])).map((k) => `${w.id}.${k}: 정답 ${JSON.stringify(w[k])} / 결과 ${JSON.stringify(doc.bundles[i][k])}`)).concat(isDeepStrictEqual(doc.checks, want.checks) ? [] : ['checks가 정답과 다름']));
  const off = { ...criteria, confirmed: false };
  same('확인하지 않은 기준으로는 시작하지 않음', [threw(() => requestText({ rules: '', criteria: off, records: list.records, dayOf: new Map() })), threw(() => buildBundles(draft, list, off))], [true, true]);
  const edit = (f) => { const d = structuredClone(draft); f(d.bundles); return buildBundles(d, list, criteria); }, codes = (r) => r.doc.checks.map((c) => c.code);
  same('없는 항목과 없는 선행 묶음은 오류', edit((b) => { b[0].items = ['r99']; b[1].links[0].from = 'B99'; }).errors.length, 2);
  same('근거 없는 연결, 도는 연결, 기준에 없는 이름을 알림', ['no-reason', 'link-cycle', 'new-name'].filter((c) => codes(edit((b) => { b[1].links[0].reason = ''; b[0].links = [{ from: 'B2', relation: '이어짐', reason: '시험' }]; b[2].level2 = '새 이름'; })).includes(c)), ['no-reason', 'link-cycle', 'new-name']);
  /* 묶음 ID 고정: 앞에 새 날을 끼워 항목 번호와 줄이 모두 밀리고, AI가 번호를 거꾸로 매긴 경우 */
  const note = new TextDecoder().decode(new Uint8Array(await readFile(new URL('note.md', at)))), read = (t, name = 'note.md') => READERS.find((r) => r.id === 'document').read([{ name, bytes: new TextEncoder().encode(t) }]);
  const again = async (text, name, change = () => {}) => { // 같은 묶음을 새 목록의 번호로 다시 적은 초안
    const l = await read(text, name), at = new Map(l.records.map((r) => [r.text, r.id])), old = new Map(list.records.map((r) => [r.id, r.text])), flip = (id) => 'B' + (draft.bundles.length + 1 - id.slice(1));
    const ids = (s) => { const [a, b = a] = s.split('-').map((x) => +x.slice(1)); return Array.from({ length: b - a + 1 }, (_, i) => at.get(old.get('r' + (a + i)))).filter(Boolean); };
    const d = { ...draft, bundles: draft.bundles.map((b) => ({ ...b, id: flip(b.id), items: b.items.flatMap(ids), links: b.links.map((x) => ({ ...x, from: flip(x.from), reason: x.reason.replace(x.from, flip(x.from)) })) })).filter((b) => b.items.length) };
    change(d.bundles, l); return buildBundles(d, l, criteria, doc);
  };
  const shape = (d) => d.bundles.map((b) => [b.id, b.summary, b.links]), before = '## 2026-01-02 (금)\n\n가상 준비물을 주문하고 도착 날짜를 적어 둠.\n\n## 2026-01-05 (월)', more = note.replace('## 2026-01-05 (월)', before);
  const moved = await again(more, '다른 이름.md', (b, l) => b.push({ ...b[0], id: 'B9', summary: '가상 준비물 주문', items: [l.records.find((r) => r.text.startsWith('가상 준비물')).id], links: [] }));
  same('다시 묶어도 ID, 연결, 연결 근거가 그대로', [shape(moved.doc).slice(0, 6), moved.ids.added, moved.ids.gone, moved.doc.lastId, checkBundles(moved.doc, docs)], [shape(doc), ['B7'], [], 7, []]);
  const less = await again(note, 'note.md', (b) => { b.splice(b.findIndex((x) => x.id === 'B1'), 1); }); // 거꾸로 매겼으므로 B1은 예전 B6
  const back = buildBundles(draft, list, criteria, less.doc);
  same('없어진 ID는 다시 쓰지 않음', [less.ids.gone, less.doc.lastId, back.ids.added, back.doc.bundles.at(-1).id], [['B6'], 6, ['B7'], 'B7']);
  const lump = (...sets) => ({ ...draft, bundles: sets.map((items, i) => ({ ...draft.bundles[0], id: 'B' + (i + 1), items })) }), whole = buildBundles(lump(['r4', 'r6-r7']), list, criteria).doc, halves = buildBundles(lump(['r4'], ['r6-r7']), list, criteria, whole);
  same('묶음이 나뉘거나 합쳐지면 기록이 많은 쪽의 ID를 쓰고 알림', [halves.ids.split, halves.doc.bundles.map((b) => [b.id, b.keys.length]), buildBundles(lump(['r4', 'r6-r7']), list, criteria, halves.doc).ids.merged], [[['B1', ['B1', 'B2']]], [['B1', 2], ['B2', 1]], [['B1', ['B1', 'B2']]]]);
  const fixed = note.replace('P 0.42, Q 0.61. solvent Q로 정함.', 'P 0.43, Q 0.61. solvent Q로 정함.'), l2 = await read(fixed), typo = buildBundles(draft, l2, criteria, doc);
  same('원문을 고쳐 지문이 바뀌면 자리와 요약으로 짐작하고 알림', [typo.doc.bundles.map((b) => b.id), typo.ids.guessed], [doc.bundles.map((b) => b.id), ['B1']]);
  const named = await again(note, 'note.md', (b) => { b[0].summary = '시료 B2를 고름'; });
  same('글 안의 번호는 고치지 않고 알림', [named.doc.bundles[0].summary, named.doc.bundles[0].needsCheck.filter((t) => t.includes('묶음 번호라면'))], ['시료 B2를 고름', ['글에 적힌 B2이(가) 묶음 번호라면 지금은 B5임']]);
  const wrong0 = edit((b) => { b[0].items = ['r99']; b[1].links[0].from = 'B99'; }), noKeys = structuredClone(doc); noKeys.bundles.forEach((b) => delete b.keys);
  same('초안의 오류는 예전 묶음이 있어도 알리고, 지문이 없는 파일은 거절', [buildBundles({ ...draft, bundles: draft.bundles.map((b, i) => (i ? b : { ...b, items: ['r99'] })) }, list, criteria, doc).errors.length, wrong0.errors.length, threw(() => buildBundles(draft, list, criteria, noKeys))], [1, 2, true]);
  same('한 줄 안의 숫자', ['2+3=6, 끝', '10 × 3 = 30', '50 µL씩 6개(총 350 µL)', '가 7표, 나 2표, 합계 10', '1,000 + 500 = 1,500', '1/3 = 0.33'].map((t) => numberChecks(t).length), [1, 0, 1, 1, 0, 0]);
  same('단위가 바뀌는 식은 건너뛰고 단위가 같은 식만 검사', ['500 µL + 1 mL = 1.5 mL', '100 µL × 10 = 1 mL', '5천 + 5천 = 1만', '20 × 5 = 100 / 2', '10 ng/µL × 5 µL = 50 ng', '10 ng/µL × 5 µL = 60 ng', '20 µL × 7 = 150 µL', '20 µL + 30 µL = 60 µL', '3명 × 5,000원 = 16,000원'].map((t) => numberChecks(t).length), [0, 0, 0, 0, 0, 1, 1, 1, 1]);
  const row = (id, timeText) => ({ id, time: null, timeText, timeFrom: 'self', heading: 1, where: { file: 'a', part: null } });
  const d = resolveDays([row('r1', '단기 4281년 12월 31일 (금)'), row('r2', '1월 2일'), row('r3', '昭和二年 四月十二日'), row('r4', '음력 3월 1일')]);
  same('연호와 연도 없는 날짜', [[...d.dayOf], d.checks.map((c) => c.code)], [[['r1', '1948-12-31'], ['r2', '1949-01-02'], ['r3', '1927-04-12']], ['date-order', 'date-unreadable', 'date-computed']]);
  const x = structuredClone(doc); x.bundles[0].summary = '=1+1'; x.bundles[0].tags = [{ group: '시료', name: '가,나;다' }];
  const sheet = toSheets(x)[0];
  same('Sheet 표 (초안 표시, 태그 글자, 수식 막기)', [sheet.name, sheet.rows[1].at(-2), toCsv(sheet.rows).includes("'=1+1"), new Set(sheet.rows.map((r) => r.length)).size], ['묶음 목록 (초안)', '#가/나/다', true, 1]);
  const utc = (time) => resolveDays([{ ...row('r1', time), time, heading: null }], { utcOffset: '+09:00' }).dayOf.get('r1');
  same('UTC로 적힌 시간을 한국 날짜로', ['2026-01-05T20:00:00Z', '2026-01-05T20:00:00+00:00', '2026-01-05T20:00:00+09:00'].map(utc), ['2026-01-06', '2026-01-06', '2026-01-05']);
  x.bundles[0].sources = [{ time: '2026-01-05T20:00:00Z', where: { file: 'a', partTitle: '가; 나', page: null, line: null, lineEnd: null } }];
  same('Sheet 표의 원문 위치 (UTC 표시, 제목의 ;)', toSheets(x)[0].rows[1][9], '가, 나 2026-01-05 20:00 UTC');
  const name = Uint8Array.of(0xb0, 0xa1, 0x2e, 0x74, 0x78, 0x74), zip = new Uint8Array(30 + 6 + 1 + 46 + 6 + 22), dv = new DataView(zip.buffer); // CP949 이름 "가.txt", 내용 "a"
  dv.setUint32(0, 0x04034b50, true); dv.setUint16(26, 6, true); zip.set(name, 30); zip[36] = 97;
  dv.setUint32(37, 0x02014b50, true); dv.setUint32(57, 1, true); dv.setUint32(61, 1, true); dv.setUint16(65, 6, true); zip.set(name, 83);
  dv.setUint32(89, 0x06054b50, true); dv.setUint16(99, 1, true); dv.setUint32(105, 37, true);
  same('한국어 Windows zip의 파일 이름', (await unzip(zip)).map((f) => [f.name, new TextDecoder().decode(f.bytes)]), [['가.txt', 'a']]);
  /* 노트용 그림: 실험 목록 표의 '관계 종류'·'연결 근거' 열 */
  const { widget, fingerprint, toSheets: input, toDays } = await import('../tools/exmap-render.mjs');
  const table = async (name) => input(await json(new URL('../examples/' + name, here))), code = (s) => widget(s, '노트', '').code;
  const plain = await table('exmap-sheet.json'), empty = structuredClone(plain), rel = await table('exmap-sheet-relations.json');
  empty[0].rows.forEach((r, i) => r.push(i ? '' : '관계 종류', i ? '' : '연결 근거'));
  same('노트용 그림: 관계 종류 칸이 비어 있으면 칸이 없을 때와 같음', [fingerprint(empty, '노트') === fingerprint(plain, '노트'), code(empty) === code(plain), code(plain).includes('확인 필요')], [true, true, false]);
  /* 실험 ID: 그날 첫 실험은 날짜만, 둘째부터 -01 */
  const days = (...ids) => [{ name: '실험 목록', rows: [plain[0].rows[0], ...ids.map((id, i) => { const r = [...plain[0].rows[1]]; r[0] = id; r[1] = id.replace("'", '').slice(0, 10).replace(/\./g, '-'); r[2] = '가상 시험 ' + (99 - i); r[8] = i && ids[0][0] === "'" ? ids[0] : '없음'; r[9] = '2026.02.02 (계획)'; return r; })] }];
  const cards = (s) => [...code(s).matchAll(/data-claude-text-id='[^']*-(id|date)' [^>]*>([^<]*)</g)].map((m) => (m[1] === 'id' ? '' : '날짜 ') + m[2]);
  same('노트용 그림: 번호 없는 날짜 ID를 실험 ID로 읽고, 같은 날은 번호 순서로 놓음', cards(days('2026.01.05-10', '2026.01.05-02', '2026.01.05', '2026.01.05-01', '2026.01.12')), ['2026.01.05', '2026.01.05-01', '2026.01.05-02', '2026.01.05-10', '2026.01.12']);
  same('노트용 그림: 첫 실험부터 -01을 붙인 예전 표도 적힌 그대로 보임', cards(days('2026.01.05-02', '2026.01.05-01', '2026.01.12-01')), ['2026.01.05-01', '2026.01.05-02', '2026.01.12-01']);
  same("노트용 그림: ID가 겹치면 ' (2)'를 붙이고, 글자로 넣은 ID의 앞 따옴표를 뺌", [cards(days("'2026.01.05", '2026.01.05', '2026.01.05-01')), code(days("'2026.01.05", '2026.01.12')).split('{link(on, ').length - 1], [['2026.01.05', '2026.01.05 (2)', '2026.01.05-01'], 1]);
  /* Result and Discussion과 후속 (PRD 4-3) */
  const one = (s, h, v) => { const c = JSON.parse(JSON.stringify(s)), [head, ...rows] = c[0].rows; if (!head.includes(h)) head.push(h); for (const r of rows) r[head.indexOf(h)] = v(r[0]); return c; };
  const shown = (s, id) => { const t = code(s); return [...t.matchAll(new RegExp(`'${id}-(?:result|next)-(\\d+)(-\\d+)?' [^>]*>([^<]*)<`, 'g'))].reduce((a, m) => { if (m[2]) a.push(a.pop() + ' ' + m[3]); else a.push(m[3]); return a; }, []); }; // 폭 때문에 나뉜 줄은 잇는다
  same('노트용 그림: 후속을 선행 칸에서 거꾸로 채우고, 후속 칸의 계획 메모는 남김', [shown(one(rel, 'Result and Discussion', () => ''), '2026-01-12'), shown(one(rel, 'Result and Discussion', () => ''), '2026-02-02')], [['2026.01.19 참고', '2026.01.19-01 병행'], ['가상 장비로 다시 확인 (계획)']]);
  same('노트용 그림: Result and Discussion 한 줄을 보이고, 빈 칸이면 제목도 보이지 않음', [shown(one(rel, 'Result and Discussion', (id) => (id === '2026.02.02' ? '값이 같음 → 끝냄' : '')), '2026-02-02')[0], (code(one(rel, 'Result and Discussion', () => '')).match(/Result and Discussion/g) || []).length], ['값이 같음 → 끝냄', 0]);
  const work = [{ name: '업무 목록', rows: [['ID', '날짜', '이름', '대분류', '중분류', '소분류', '선행', '관계 종류', '연결 근거', '후속', '상태', 'Result and Discussion', '담당자', '도구'], ['2026.01.05', '2026-01-05', '가상 견적', '#행사', '#장소', '#조사', '', '', '', '', '완료', 'A홀이 쌈 → A홀로 예약', '#가상인1', '#메일'], ['2026.01.05-01', '2026-01-05', '가상 예약', '#행사', '#장소', '#확정', '2026.01.05', '이어짐', '견적에서 고름', '', '초안', '', '#가상인2', '#전화']] }];
  same('노트용 그림: 공통 칸 이름으로 만든 업무 Sheet도 읽음', ['가상 예약', '초안', 'A홀이 쌈 → A홀로 예약', '#가상인2', '2026.01.05 이어짐: 견적에서 고름'].filter((t) => !code(work).includes('>' + t + '<')), []);
  const drawn = [...code(rel).matchAll(/\{link\(on, \d+, `[^`]*`, '([^']*)', ([\d.]+), ([\d.]+), (\d)\)\}/g)].map((m) => m.slice(1).join(' '));
  same('노트용 그림: 실험 표의 관계 종류 3가지 선 모양', [drawn.length, [...new Set(drawn)].sort()], [7, ['5 4 1.25 1 1', 'none 0.9 1 0', 'none 1.25 0.4 1']]);
  const cut = structuredClone(rel); cut[0].rows[5][9] = '이어짐; 끼어듦';
  const par = structuredClone(rel); par[0].rows[5][9] = '이어짐; 병행';
  same('노트용 그림: 실험 표에 적힌 끼어듦은 병행으로 그림', [code(cut) === code(par), code(cut).includes('끼어듦')], [true, false]);
  const bun = [{ name: '묶음 목록', rows: [['묶음 ID', '요약', '날짜', '선행 묶음', '관계 종류', '연결 근거', '원문 위치'], ['B1', '가상 점검', '2026-01-05', '', '', '', '가상.txt 1줄'], ['B2', '가상 시험', '2026-01-06', 'B1', '끼어듦', '점검 때문에 멈춤', '가상.txt 2줄']] }];
  same('노트용 그림: 묶음 표의 끼어듦은 전의 모양과 뜻 그대로', [code(bun).includes('9 5 2 5'), code(bun).includes('끼어듦: 다른 일 때문에 멈췄다가 다시 함')], [true, true]);
  const blank = (...v) => { const s = structuredClone(rel); v.forEach((x, i) => { s[0].rows[i + 1][7] = x; }); return code(s); }, words = ['미확인', '#미확인', '해당없음', '해당 없음', '미분류', '없음'];
  same('노트용 그림: 값이 없다는 뜻의 글은 태그로 그리지 않고 빈 칸과 같음', [blank(...words) === blank(...words.map(() => '')), blank('#측정P, 미확인') === blank('#측정P'), blank('#미확인 측정').includes('미확인 측정')], [true, true, true]);
  const all = code(rel);
  same('노트용 그림: 강조색은 한 곳에서만 정하고, 선은 나온 카드의 아래 끝에서 시작', [all.split('--cds-chart-categorical-1)').length - 1, all.includes('242 140 40'), (all.match(/`M[\d.]+ \$\{low\([\d.]+, \d+, 'card-/g) || []).length], [1, true, 7]);
  const mixed = structuredClone(rel), only = structuredClone(rel); mixed[0].rows[2][9] = mixed[0].rows[2][10] = ''; only[0].rows.slice(1).forEach((r) => { if (r[9]) { r[8] = r[8].split(';')[0]; r[9] = '이어짐'; r[10] = '같은 조건'; } });
  const legend = (s) => [...code(s).matchAll(/data-claude-text-id='legend-link-\d+' [^>]*>([^<]*)</g)].map((m) => m[1]), MEAN = ['이어짐: 같은 실험의 다음 단계. 시료와 방법이 같음', '병행: 같은 기간에 따로 진행한 실험', '참고: 흐름상 관련은 있지만 같은 실험은 아님'];
  same('노트용 그림: 범례에 선마다 뜻을 적고, 관계 종류를 적지 않은 연결이 섞이면 그것도 적음', [legend(rel), legend(mixed).at(-1), legend(only), legend(plain)], [MEAN, '관계 종류를 적지 않은 연결', [MEAN[0]], []]);
  /* 여러 날 이어진 실험 (PRD 4-1): 카드 1장, 펼치면 날짜별 기록 */
  const raw = await json(new URL('../examples/exmap-sheet-relations.json', here)), withDays = (d) => widget(rel, '노트', '', toDays({ 일차: d })), many = withDays(raw['일차']);
  const count = (t, re) => (t.match(re) || []).length, dayText = (t) => [...t.matchAll(/data-claude-text-id='[^']*-days-\d+' [^>]*>([^<]*)</g)].map((m) => m[1]);
  same('노트용 그림: 일차 목록이 없거나 비어 있으면 전과 같음', [undefined, {}, { '2026.01.12': [] }].map((d) => withDays(d).code === code(rel)), [true, true, true]);
  same('노트용 그림: 일차가 있어도 카드 수, 선, 접힌 높이는 그대로', [/onClick=/g, /\{link\(on, /g].map((re) => count(many.code, re) === count(code(rel), re)).concat(many.height === widget(rel, '노트', '').height), [true, true, true]);
  same('노트용 그림: 날짜별 기록을 날짜 순서로 보임', dayText(withDays({ '2026.01.12': [{ 날짜: '2026.1.13', 이름: '2일차', 요약: '다시 잼' }, { 날짜: '2026-01-12', 요약: '처음 잼' }] }).code), ['2026-01-12', '처음 잼', '2026-01-13 · 2일차', '다시 잼']);
  same('노트용 그림: 표에 없는 ID는 그리지 않고 알림', [withDays({ '2026.09.09': [{ 날짜: '2026-09-09', 요약: '가' }] })].map((w) => [w.unknownDays, w.code === code(rel)])[0], [['2026.09.09'], true]);
  const lines = (s) => [...withDays({ '2026.01.12': [{ 날짜: '2026-01-12', 요약: s }] }).code.matchAll(/data-claude-text-id='[^']*-days-2(?:-\d+)?' [^>]*>([^<]*)</g)].map((m) => m[1]);
  same('노트용 그림: 요약의 마지막 줄에 짧은 단어 하나만 남기지 않음', [lines('가상 농도를 다시 AB 런'), lines('가상 농도를 다시 AB 런 준비함'), lines('가상시험이름을띄어쓰지 끝'), lines('짧은 런')], [['가상 농도를 다시', 'AB 런'], ['가상 농도를 다시 AB', '런 준비함'], ['가상시험이름을띄어쓰', '지 끝'], ['짧은 런']]);
  const bad = (d) => { try { toDays({ 일차: d }); return ''; } catch (e) { return e.message; } };
  same('노트용 그림: 일차의 날짜에 연도가 없거나 모양이 다르면 멈춤', [bad({ A: [{ 날짜: '01.13' }] }), bad([]), bad({ A: '가' })].map(Boolean), [true, true, true]);
  const wrong = structuredClone(rel); wrong[0].rows[2][9] = '연속';
  same('노트용 그림: 근거가 없거나 없는 관계 종류를 적으면 확인 필요', [rel, wrong].map((s) => (code(s).match(/-check'/g) || []).length), [1, 2]);
}
process.exit(fail ? 1 : 0);
