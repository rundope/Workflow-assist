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
  const { widget, fingerprint, toSheets: input } = await import('../tools/exmap-render.mjs');
  const table = async (name) => input(await json(new URL('../examples/' + name, here))), code = (s) => widget(s, '노트', '').code;
  const plain = await table('exmap-sheet.json'), empty = structuredClone(plain), rel = await table('exmap-sheet-relations.json');
  empty[0].rows.forEach((r, i) => r.push(i ? '' : '관계 종류', i ? '' : '연결 근거'));
  same('노트용 그림: 관계 종류 칸이 비어 있으면 칸이 없을 때와 같음', [fingerprint(empty, '노트') === fingerprint(plain, '노트'), code(empty) === code(plain), code(plain).includes('확인 필요')], [true, true, false]);
  const drawn = [...code(rel).matchAll(/\{link\(on, \d+, `[^`]*`, '([^']*)', ([\d.]+), ([\d.]+), (\d)\)\}/g)].map((m) => m.slice(1).join(' '));
  same('노트용 그림: 관계 종류 4가지 선 모양', [drawn.length, [...new Set(drawn)].sort()], [7, ['5 4 1.25 1 1', '9 5 2 5 1.25 1 1', 'none 0.9 1 0', 'none 1.25 0.4 1']]);
  const all = code(rel);
  same('노트용 그림: 강조색은 한 곳에서만 정하고, 선은 나온 카드의 아래 끝에서 시작', [all.split('--cds-chart-categorical-1)').length - 1, all.includes('242 140 40'), (all.match(/`M[\d.]+ \$\{low\([\d.]+, \d+, 'card-/g) || []).length], [1, true, 7]);
  const wrong = structuredClone(rel); wrong[0].rows[2][9] = '연속';
  same('노트용 그림: 근거가 없거나 없는 관계 종류를 적으면 확인 필요', [rel, wrong].map((s) => (code(s).match(/-check'/g) || []).length), [1, 2]);
}
process.exit(fail ? 1 : 0);
