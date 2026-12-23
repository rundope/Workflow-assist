/* 사용자가 넣은 파일들 → 읽는 부분에 넘길 [{ name, bytes }]. zip은 안에 든 zip까지 풀고, 이름이 겹치면 어디에서 왔는지 앞에 붙인다.
   브라우저와 Node에서 같이 동작한다. */
import { isZip, unzip } from './unzip.mjs';
const WANT = /\.(json|txt|text|csv|md|markdown|pdf|zip)$/i;

async function open(name, bytes, depth) {
  if (!isZip(bytes)) return [{ name, bytes }];
  if (depth > 3) throw new Error(`${name}: zip 안의 zip이 너무 깊습니다`);
  const out = [];
  for (const f of await unzip(bytes, (n) => WANT.test(n))) {
    // 안쪽 zip에서 나온 파일은 그 zip의 이름을 폴더처럼 앞에 붙인다. 두 zip의 같은 이름이 섞이지 않게 하려고
    if (isZip(f.bytes)) for (const g of await open(f.name, f.bytes, depth + 1)) out.push({ ...g, name: f.name.replace(/\.zip$/i, '') + '/' + g.name });
    else out.push(f);
  }
  return out;
}

/** inputs = [{ name, from, bytes }]. from = 파일이 있던 폴더 이름(이름이 겹칠 때만 씀) */
export async function expand(inputs) {
  const groups = [];
  for (const i of inputs) groups.push({ label: isZip(i.bytes) ? i.name.replace(/\.zip$/i, '') : i.from || '', files: await open(i.name, i.bytes, 1) });
  const count = new Map();
  for (const g of groups) for (const f of g.files) count.set(f.name, (count.get(f.name) || 0) + 1);
  const out = [], used = new Set();
  for (const g of groups) {
    const clash = g.files.some((f) => count.get(f.name) > 1); // 한 묶음의 파일은 함께 옮겨야 나뉜 파일의 번호를 셀 수 있다
    const names = (k) => g.files.map((f) => (clash ? [g.label, k > 1 ? k : ''].filter(Boolean).join('-') + '/' : '') + f.name);
    let k = clash && !g.label ? 2 : 1;
    while (names(k).some((n) => used.has(n))) k++;
    names(k).forEach((name, i) => { used.add(name); out.push({ name, bytes: g.files[i].bytes }); });
  }
  return out;
}
