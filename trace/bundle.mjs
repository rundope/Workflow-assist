#!/usr/bin/env node
/* 공통 목록 → 묶음 → Sheet. 내용은 파일에만 쓰고 화면에는 개수와 확인할 점의 종류만 보여 준다. 밖으로 보내는 요청은 없다.
   node trace/bundle.mjs request 목록.json --criteria 기준.json --out 요청 [--part 2 --draft 답1.json]   AI에게 줄 글 (요청-1.md…)
   node trace/bundle.mjs build   목록.json --criteria 기준.json --draft 답1.json [--draft 답2.json] --out 묶음.json
                                 [--base 예전묶음.json]   다시 묶을 때. 이어지는 묶음의 ID를 그대로 둠
   node trace/bundle.mjs sheet   묶음.json --out 묶음-sheet.json [--csv 묶음.csv]                      Exmap 그리기 입력
   node trace/bundle.mjs confirm 묶음.json --out 묶음-확인.json                                       사용자가 확인했다고 말한 뒤에만 */
import { access, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { buildBundles, mergeDrafts, requestText, splitRecords } from './bundle/bundle.mjs';
import { resolveDays } from './bundle/dates.mjs';
import { toCsv, toSheets } from './bundle/sheet.mjs';
import { checkBundles, checkCriteria, checkDraft, checkRecords } from './lib/validate.mjs';
import { loadSchemas } from './lib/schemas.mjs';

try {
  const { values: o, positionals: [cmd, input] } = parseArgs({ allowPositionals: true, options: { criteria: { type: 'string' }, draft: { type: 'string', multiple: true }, base: { type: 'string' }, part: { type: 'string' }, out: { type: 'string' }, csv: { type: 'string' } } });
  if (!['request', 'build', 'sheet', 'confirm'].includes(cmd) || !input || !o.out) throw new Error('사용: node trace/bundle.mjs request|build|sheet|confirm <입력.json> --out <출력> (자세한 것은 파일 첫머리)');
  const docs = await loadSchemas();
  const load = async (p, check) => { const v = JSON.parse(await readFile(p, 'utf8')), bad = check(v, docs); if (bad.length) throw new Error(`${p}: 규격과 다릅니다\n` + bad.slice(0, 10).join('\n')); return v; };
  const save = (p, v) => writeFile(p, typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n');
  if (cmd === 'request' || cmd === 'build') {
    if (!o.criteria) throw new Error('--criteria 분류 기준 파일이 필요합니다');
    const list = await load(input, checkRecords), criteria = await load(o.criteria, checkCriteria), draft = mergeDrafts(await Promise.all((o.draft || []).map((p) => load(p, checkDraft))));
    if (cmd === 'request') {
      const parts = splitRecords(list.records), n = +(o.part || 1), { dayOf } = resolveDays(list.records, criteria);
      if (!parts[n - 1]) throw new Error(`나눈 부분은 ${parts.length}개입니다`);
      if (n > 1 && !draft.bundles.length) throw new Error('두 번째 부분부터는 앞에서 받은 답을 --draft로 넣어야 같은 목적이 한 묶음으로 이어집니다');
      const rules = await readFile(new URL('bundle/RULES.md', import.meta.url), 'utf8');
      await save(`${o.out}-${n}.md`, requestText({ rules, criteria, records: parts[n - 1], dayOf, done: draft.bundles, part: n, parts: parts.length }));
      console.log(`요청 ${n}/${parts.length}: 항목 ${parts[n - 1].length}개`);
    } else {
      if (!draft.bundles.length) throw new Error('--draft AI의 답이 필요합니다');
      // 있던 묶음 파일을 --base 없이 덮어쓰면 ID가 새로 매겨진다
      if (!o.base && await access(o.out).then(() => true, () => false)) throw new Error(`${o.out}이(가) 이미 있습니다. 묶음 ID를 이어 가려면 --base ${o.out}을 붙이고, 새로 시작하려면 다른 이름으로 저장하세요`);
      const { errors, doc, ids } = buildBundles(draft, list, criteria, o.base ? await load(o.base, checkBundles) : null);
      if (errors.length) throw new Error('초안을 고쳐야 합니다\n' + errors.join('\n'));
      const bad = checkBundles(doc, docs);
      if (bad.length) throw new Error('규격과 다릅니다\n' + bad.slice(0, 10).join('\n'));
      await save(o.out, doc);
      const n = new Map(); doc.checks.forEach((c) => n.set(c.code, (n.get(c.code) || 0) + 1));
      console.log(`묶음 ${doc.bundles.length}개 (초안), 연결 ${doc.bundles.reduce((a, b) => a + b.links.length, 0)}개, 확인할 점 ${doc.checks.length}개`);
      for (const [k, v] of n) console.log(`  ${k} ${v}`);
      if (ids) {
        const some = (a) => (a.length ? ` (${a.join(', ')})` : '');
        console.log(`묶음 ID: 그대로 ${ids.kept.length}개, 새로 ${ids.added.length}개${some(ids.added)}, 없어짐 ${ids.gone.length}개${some(ids.gone)}`);
        for (const [from, a] of ids.split) console.log(`  나뉨 ${from} → ${a.join(', ')}`);
        for (const [to, a] of ids.merged) console.log(`  합쳐짐 ${a.join(', ')} → ${to}`);
        if (ids.guessed.length) console.log(`  원문이 바뀌어 자리와 요약으로 짐작함${some(ids.guessed)}. 같은 묶음인지 확인이 필요함`);
      }
    }
  } else {
    const doc = await load(input, checkBundles);
    if (cmd === 'confirm') { await save(o.out, { ...doc, status: '확인됨' }); console.log(`묶음 ${doc.bundles.length}개를 확인됨으로 바꿈. 남은 확인할 점 ${doc.checks.length}개`); }
    else { const sheets = toSheets(doc); await save(o.out, { sheets }); if (o.csv) await save(o.csv, toCsv(sheets[0].rows)); console.log(`${sheets[0].name}: ${sheets[0].rows.length - 1}줄`); }
  }
} catch (e) { console.error('오류: ' + e.message); process.exit(1); }
