#!/usr/bin/env node
/* 시험. node trace/check.mjs          → 규격, 예시, 만들어진 읽는 부분 모두
         node trace/check.mjs claude   → 그 읽는 부분만 (아직 ready가 아니면 실패)
   예시 하나 = readers/<이름>/samples/<예시>/ 폴더: 입력 파일들 + expected.json(정답). 읽지 않아야 할 파일도 함께 넣을 수 있다. 폴더를 더하면 시험도 늘어난다. */
import { readdir, readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { READERS } from './readers/index.mjs';
import { checkRecords, checkBundles } from './lib/validate.mjs';
import { loadSchemas } from './lib/schemas.mjs';

const only = process.argv[2], here = new URL('./', import.meta.url), docs = await loadSchemas();
let fail = 0;
const say = (name, bad) => { console.log(`${bad.length ? '실패' : '통과'}  ${name}`); bad.slice(0, 8).forEach((b) => console.log('      ' + b)); if (bad.length) fail++; };
const json = async (u) => JSON.parse(await readFile(u, 'utf8'));
const list = async (u) => (await readdir(u, { withFileTypes: true })).filter((e) => !e.name.startsWith('.'));
const tally = (ws) => JSON.stringify(ws.map((w) => w.code + ':' + w.count).sort());

if (only && !READERS.some((r) => r.id === only)) { console.error('없는 이름: ' + only); process.exit(1); }
for (const r of READERS.filter((x) => !only || x.id === only)) {
  const dir = new URL(`readers/${r.id}/`, here);
  const walk = async (u) => (await Promise.all((await list(u)).map((e) => e.isDirectory() ? (e.name === 'samples' ? [] : walk(new URL(e.name + '/', u))) : /\.m?js$/.test(e.name) ? [new URL(e.name, u)] : []))).flat();
  const bad = [];
  for (const f of await walk(dir)) {
    const m = (await readFile(f, 'utf8')).match(/from\s*['"](?!\.)[^'"]*['"]|import\s*\(|require\s*\(|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|\bBuffer\b|\bprocess\./);
    if (m) bad.push(`${f.pathname.split('/').pop()}: 브라우저에서 그대로 쓸 수 없거나 밖으로 요청하는 코드 "${m[0]}"`);
  }
  say(`${r.id} 코드 규칙`, bad);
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
if (!only) say('실험노트 예시의 묶음 정답 규격', checkBundles(await json(new URL('samples/lab-note/expected-bundles.json', here)), docs));
process.exit(fail ? 1 : 0);
