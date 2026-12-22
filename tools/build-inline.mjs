// src/exmap.js를 index.html의 <!-- exmap:begin --> … <!-- exmap:end --> 사이에 그대로 끼워 넣는다.
// index.html 한 파일만 내려받아 인터넷 없이 열어도 동작하게 하려는 것이다. 외부 패키지는 쓰지 않는다.
//
//   node tools/build-inline.mjs          index.html을 갱신
//   node tools/build-inline.mjs --check  index.html이 src/exmap.js와 같은지 확인만 (다르면 exit 1)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'index.html');
const srcPath = join(root, 'src', 'exmap.js');

const html = readFileSync(htmlPath, 'utf8');
const src = readFileSync(srcPath, 'utf8');
if (/<\/script/i.test(src)) { console.error('src/exmap.js must not contain "</script"'); process.exit(1); }

const BEGIN = '<!-- exmap:begin -->', END = '<!-- exmap:end -->';
const a = html.indexOf(BEGIN), b = html.indexOf(END);
if (a < 0 || b < a) { console.error('markers not found in index.html'); process.exit(1); }

const block = `${BEGIN}\n<!-- generated from src/exmap.js by tools/build-inline.mjs: edit the source file, not this block -->\n<script>\n${src.trimEnd()}\n</script>\n${END}`;
const next = html.slice(0, a) + block + html.slice(b + END.length);

if (process.argv.includes('--check')) {
  if (next !== html) { console.error('index.html is out of date: run node tools/build-inline.mjs'); process.exit(1); }
  console.log('index.html is up to date');
} else {
  writeFileSync(htmlPath, next);
  console.log(`inlined ${src.length} chars of src/exmap.js into index.html`);
}
