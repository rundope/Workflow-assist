#!/usr/bin/env node
/* 파일 → 공통 목록. 사용: node trace/run.mjs <파일...> --out <결과.json> [--reader claude|chatgpt|kakaotalk|document]
   내용은 --out 파일에만 쓰고 화면에는 개수만 보여 준다. 밖으로 보내는 요청은 없다. */
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { READERS, pickReader } from './readers/index.mjs';
import { isZip, unzip } from './lib/unzip.mjs';
import { checkRecords } from './lib/validate.mjs';
import { loadSchemas } from './lib/schemas.mjs';

try {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, reader: { type: 'string' } } });
  if (!positionals.length || !o.out) throw new Error('사용: node trace/run.mjs <파일...> --out <결과.json> [--reader 이름]');
  const files = [];
  for (const p of positionals) {
    const bytes = new Uint8Array(await readFile(p));
    if (isZip(bytes)) files.push(...await unzip(bytes, (n) => /\.(json|txt|csv|md|pdf)$/i.test(n)));
    else files.push({ name: basename(p), bytes });
  }
  const reader = o.reader ? READERS.find((r) => r.id === o.reader) : pickReader(files);
  if (!reader) throw new Error('읽을 수 있는 형식이 아닙니다');
  const list = await reader.read(files);
  const bad = checkRecords(list, await loadSchemas());
  if (bad.length) throw new Error('규격과 다릅니다\n' + bad.slice(0, 10).join('\n'));
  await writeFile(o.out, JSON.stringify(list, null, 2) + '\n');
  console.log(`${reader.id}: 항목 ${list.records.length}개`);
  for (const w of list.warnings) console.log(`  알림 ${w.code} ${w.count}건: ${w.message}`);
} catch (e) { console.error('오류: ' + e.message); process.exit(1); }
