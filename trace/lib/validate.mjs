/* 이 폴더의 schema 두 개를 검사하는 작은 검사기. 여기서 쓰는 키워드만 지원하고, 모르는 키워드가 나오면 오류를 낸다. */
const KNOWN = new Set(['$schema', 'title', 'description', '$defs', '$ref', 'type', 'enum', 'const', 'pattern', 'minLength', 'minimum', 'minItems', 'required', 'properties', 'additionalProperties', 'items']);
const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);

function walk(v, s, doc, docs, at, out) {
  for (const k of Object.keys(s)) if (!KNOWN.has(k)) throw new Error('schema: 지원하지 않는 키워드 ' + k);
  if (s.$ref) {
    const [file, path] = s.$ref.split('#');
    const d = file ? docs[file] : doc;
    return walk(v, path.split('/').slice(1).reduce((o, k) => o[k], d), d, docs, at, out);
  }
  const t = typeOf(v), err = (m) => out.push(`${at}: ${m}`);
  if (s.type && ![].concat(s.type).includes(t)) return err(`${[].concat(s.type).join('/')}이어야 하는데 ${t}`);
  if ('const' in s && v !== s.const) err(`${JSON.stringify(s.const)}이어야 함`);
  if (s.enum && !s.enum.includes(v)) err(`허용되지 않는 값 ${JSON.stringify(v)}`);
  if (t === 'string') {
    if (s.minLength && v.length < s.minLength) err('비어 있음');
    if (s.pattern && !new RegExp(s.pattern, 'u').test(v)) err(`형식이 다름 ${JSON.stringify(v)}`);
  }
  if (t === 'integer' && s.minimum != null && v < s.minimum) err(`${s.minimum} 이상이어야 함`);
  if (t === 'array') {
    if (s.minItems && v.length < s.minItems) err(`${s.minItems}개 이상이어야 함`);
    if (s.items) v.forEach((x, i) => walk(x, s.items, doc, docs, `${at}[${i}]`, out));
  }
  if (t === 'object') {
    for (const k of s.required || []) if (!Object.hasOwn(v, k)) err(`${k} 없음`);
    for (const k of Object.keys(v)) {
      if (s.properties && Object.hasOwn(s.properties, k)) walk(v[k], s.properties[k], doc, docs, `${at}.${k}`, out);
      else if (s.additionalProperties === false) err(`정해지지 않은 칸 ${k}`);
    }
  }
}

const realDate = (d) => { const [y, m, n] = d.split('-').map(Number), x = new Date(Date.UTC(y, m - 1, n)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === n; };

export function checkRecords(data, docs) {
  const out = [];
  walk(data, docs['records.schema.json'], docs['records.schema.json'], docs, '목록', out);
  if (out.length) return out;
  data.records.forEach((r, i) => {
    const at = `목록.records[${i}]`, w = r.where;
    if (r.id !== 'r' + (i + 1)) out.push(`${at}.id: 순서대로 r${i + 1}이어야 함`);
    if (r.time && !realDate(r.time.slice(0, 10))) out.push(`${at}.time: 없는 날짜 ${r.time}`);
    if ((r.time !== null) !== (r.timeFrom !== null)) out.push(`${at}.timeFrom: time이 있을 때만 적음`);
    if (r.time && !r.timeText) out.push(`${at}.timeText: time이 있으면 원문 표기도 적음`);
    if (!r.text && !r.attachments.length) out.push(`${at}: 내용과 첨부가 모두 비어 있음`);
    if (!data.source.files.includes(w.file)) out.push(`${at}.where.file: source.files에 없음`);
    if ((w.line === null) !== (w.lineEnd === null) || w.lineEnd < w.line) out.push(`${at}.where: line과 lineEnd가 맞지 않음`);
    if (w.item === null && w.page === null && w.line === null) out.push(`${at}.where: item, page, line 중 하나는 있어야 함`);
  });
  return out;
}

const only = (name) => (data, docs) => { const out = []; walk(data, docs[name + '.schema.json'], docs[name + '.schema.json'], docs, name === 'draft' ? '묶음 초안' : '분류 기준', out); return out; };
export const checkDraft = only('draft'), checkCriteria = only('criteria');

export function checkBundles(data, docs) {
  const out = [];
  walk(data, docs['bundles.schema.json'], docs['bundles.schema.json'], docs, '묶음표', out);
  if (out.length) return out;
  const ids = new Set();
  for (const c of data.checks) for (const b of c.bundles) if (!data.bundles.some((x) => x.id === b)) out.push(`checks: 묶음 ${b}을(를) 찾을 수 없음`);
  for (const b of data.bundles) { if (ids.has(b.id)) out.push(`${b.id}: 묶음 ID가 겹침`); ids.add(b.id); }
  for (const b of data.bundles) {
    if (b.date && !(realDate(b.date.start) && realDate(b.date.end) && b.date.start <= b.date.end)) out.push(`${b.id}: 날짜가 맞지 않음`);
    for (const l of b.links) {
      if (l.from === b.id || !ids.has(l.from)) out.push(`${b.id}: 선행 묶음 ${l.from}을(를) 찾을 수 없음`);
      if (!l.reason.trim() && !b.needsCheck.length) out.push(`${b.id}: 연결 근거가 비었는데 확인 필요가 없음`);
    }
  }
  return out;
}
