/* PDF 파일 구조 읽기: 객체, 교차 참조표, 압축 풀기. 외부 패키지 없이 브라우저 기능(DecompressionStream)만 쓴다.
   암호가 걸린 파일은 읽지 않는다. 이름은 Name, 참조는 Ref, 문자열은 Uint8Array, 사전은 Map이다. */
export class Name { constructor(v) { this.v = v; } }
export class Ref { constructor(n) { this.n = n; } }
export class Op { constructor(v) { this.v = v; } }
export class Stream { constructor(dict, bytes) { this.dict = dict; this.bytes = bytes; } }
const EOF = new Op('');
const WS = new Uint8Array(256), DELIM = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1;
for (const c of '()<>[]{}/%') DELIM[c.charCodeAt(0)] = 1;
const hex = (c) => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);
export const latin = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };

export class Lexer {
  constructor(b, p = 0) { this.b = b; this.p = p; }
  space() {
    const { b } = this;
    for (;;) {
      while (this.p < b.length && WS[b[this.p]]) this.p++;
      if (b[this.p] !== 37) return;
      while (this.p < b.length && b[this.p] !== 10 && b[this.p] !== 13) this.p++;
    }
  }
  word() { const s = this.p; while (this.p < this.b.length && !WS[this.b[this.p]] && !DELIM[this.b[this.p]]) this.p++; return latin(this.b.subarray(s, this.p)); }
  /** 값 하나. 끝이면 Op('') */
  next(refs = false, depth = 0) {
    this.space();
    const { b } = this, c = b[this.p];
    if (this.p >= b.length || depth > 200) return EOF;
    if (c === 47) { this.p++; return new Name(this.word().replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))); }
    if (c === 40) return this.str();
    if (c === 60) {
      if (b[this.p + 1] !== 60) return this.hexStr();
      this.p += 2;
      const m = new Map();
      for (;;) {
        const k = this.next(refs, depth + 1);
        if (k === EOF || (k instanceof Op && k.v === '>>')) return m;
        if (!(k instanceof Name)) continue;
        const v = this.next(refs, depth + 1);
        if (v instanceof Op) { if (v === EOF || v.v === '>>') return m; continue; }
        m.set(k.v, v);
      }
    }
    if (c === 62 && b[this.p + 1] === 62) { this.p += 2; return new Op('>>'); }
    if (c === 91) {
      this.p++;
      const a = [];
      for (;;) { const v = this.next(refs, depth + 1); if (v === EOF || (v instanceof Op && v.v === ']')) return a; if (!(v instanceof Op)) a.push(v); }
    }
    if (DELIM[c]) { this.p++; return new Op(String.fromCharCode(c)); }
    const w = this.word();
    if (/^[+-]*\d*\.?\d*(?:-\d*)?$/.test(w) && /\d/.test(w)) {
      if (refs && /^\d+$/.test(w)) {
        const at = this.p; this.space(); const g = this.word(); this.space();
        if (/^\d+$/.test(g) && b[this.p] === 82 && (this.p + 1 >= b.length || WS[b[this.p + 1]] || DELIM[b[this.p + 1]])) { this.p++; return new Ref(+w); }
        this.p = at;
      }
      return parseFloat(w.replace(/^[+-]*-/, '-')) || 0;
    }
    return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : new Op(w);
  }
  str() {
    const { b } = this, o = [];
    let depth = 1; this.p++;
    while (this.p < b.length) {
      let c = b[this.p++];
      if (c === 40) depth++; else if (c === 41 && --depth === 0) break;
      if (c === 92) {
        c = b[this.p++];
        const esc = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 }[c];
        if (esc) c = esc;
        else if (c >= 48 && c < 56) { let n = c - 48; for (let k = 0; k < 2 && b[this.p] >= 48 && b[this.p] < 56; k++) n = n * 8 + b[this.p++] - 48; c = n & 255; }
        else if (c === 13) { if (b[this.p] === 10) this.p++; continue; } else if (c === 10) continue;
      } else if (c === 13) { if (b[this.p] === 10) this.p++; c = 10; }
      o.push(c);
    }
    return Uint8Array.from(o);
  }
  hexStr() {
    const { b } = this, o = [];
    this.p++;
    while (this.p < b.length && b[this.p] !== 62) { const h = hex(b[this.p++]); if (h >= 0) o.push(h); }
    this.p++;
    if (o.length % 2) o.push(0);
    return Uint8Array.from({ length: o.length / 2 }, (_, i) => o[2 * i] * 16 + o[2 * i + 1]);
  }
}

const find = (b, s, from = 0, end = b.length) => { const c = [...s].map((x) => x.charCodeAt(0)); outer: for (let i = b.indexOf(c[0], from); i >= 0 && i + c.length <= end; i = b.indexOf(c[0], i + 1)) { for (let k = 1; k < c.length; k++) if (b[i + k] !== c[k]) continue outer; return i; } return -1; };

const LIMIT = 256 << 20; // 압축을 풀었을 때 이보다 큰 자료는 읽지 않는다
async function inflate(bytes) {
  const run = async (kind, data) => {
    const ds = new DecompressionStream(kind), w = ds.writable.getWriter(), r = ds.readable.getReader(), out = [];
    let n = 0, ok = true;
    w.write(data).catch(() => {}); w.close().catch(() => {});
    try { for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > LIMIT) throw new Error('너무 큰 자료'); out.push(value); } } catch { ok = false; } // 뒤에 군더더기가 붙은 자료는 풀린 데까지 쓴다
    const all = new Uint8Array(n > LIMIT ? 0 : n); let p = 0;
    if (all.length) for (const x of out) { all.set(x, p); p += x.length; }
    return { all, ok };
  };
  const a = await run('deflate', bytes);
  if (a.ok || a.all.length) return a.all;
  return (await run('deflate-raw', bytes.subarray(2))).all;
}
function predictor(b, parms) {
  const kind = parms.get('Predictor') || 1;
  if (kind < 2) return b;
  const colors = parms.get('Colors') || 1, bpc = parms.get('BitsPerComponent') || 8, cols = parms.get('Columns') || 1;
  const bpp = Math.max(1, (colors * bpc) >> 3), row = (colors * bpc * cols + 7) >> 3;
  if (kind === 2) { const o = b.slice(); if (bpc === 8) for (let i = 0; i < o.length; i++) if (i % row >= bpp) o[i] += o[i - bpp]; return o; }
  const rows = Math.ceil(b.length / (row + 1)), o = new Uint8Array(rows * row);
  for (let y = 0; y < rows; y++) {
    const f = b[y * (row + 1)], at = y * row;
    for (let x = 0; x < row; x++) {
      const v = b[y * (row + 1) + 1 + x] || 0, l = x >= bpp ? o[at + x - bpp] : 0, u = y ? o[at + x - row] : 0, ul = y && x >= bpp ? o[at + x - row - bpp] : 0;
      let add = 0;
      if (f === 1) add = l; else if (f === 2) add = u; else if (f === 3) add = (l + u) >> 1;
      else if (f === 4) { const p = l + u - ul, a = Math.abs(p - l), q = Math.abs(p - u), c = Math.abs(p - ul); add = a <= q && a <= c ? l : q <= c ? u : ul; }
      o[at + x] = v + add;
    }
  }
  return o;
}
function lzw(b, early) {
  const out = []; let dict, bits = 9, buf = 0, n = 0, prev = null;
  const reset = () => { dict = Array.from({ length: 258 }, (_, i) => [i]); bits = 9; prev = null; };
  reset();
  for (const c of b) {
    buf = ((buf << 8) | c) & 0xffffff; n += 8;
    if (n < bits) continue;
    const code = (buf >> (n - bits)) & ((1 << bits) - 1); n -= bits;
    if (code === 256) { reset(); continue; }
    if (code === 257) break;
    const e = code < dict.length ? dict[code] : prev && [...prev, prev[0]];
    if (!e) break;
    for (const x of e) out.push(x);
    if (prev) dict.push([...prev, e[0]]);
    prev = e;
    const size = dict.length + early + (prev ? 0 : 1);
    bits = size >= 2048 ? 12 : size >= 1024 ? 11 : size >= 512 ? 10 : 9;
  }
  return Uint8Array.from(out);
}
function ascii85(b) {
  const o = []; let t = [];
  for (const c of b) {
    if (c === 126) break;
    if (c === 122 && !t.length) { o.push(0, 0, 0, 0); continue; }
    if (c < 33 || c > 117) continue;
    t.push(c - 33);
    if (t.length === 5) { const v = t.reduce((a, x) => a * 85 + x, 0); o.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); t = []; }
  }
  if (t.length > 1) { const k = t.length - 1; while (t.length < 5) t.push(84); const v = t.reduce((a, x) => a * 85 + x, 0); o.push(...[(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255].slice(0, k)); }
  return Uint8Array.from(o);
}
function runLength(b) {
  const o = [];
  for (let i = 0; i < b.length;) { const n = b[i++]; if (n === 128) break; if (n < 128) { for (let k = 0; k <= n && i < b.length; k++) o.push(b[i++]); } else { for (let k = 0; k < 257 - n; k++) o.push(b[i]); i++; } }
  return Uint8Array.from(o);
}

export class Pdf {
  constructor(b) { this.b = b; this.xref = new Map(); this.cache = new Map(); this.trailer = new Map(); }

  static async open(bytes) {
    const pdf = new Pdf(bytes);
    try { await pdf.readXref(); if (!(await pdf.pages()).length) throw new Error(); } catch { await pdf.rebuild(); }
    return pdf;
  }
  get encrypted() { return !!this.trailer.get('Encrypt'); }

  async readXref() {
    const { b } = this, tail = latin(b.subarray(Math.max(0, b.length - 2048))), m = [...tail.matchAll(/startxref\s+(\d+)/g)].pop();
    const base = Math.max(0, find(b, '%PDF-', 0, Math.min(b.length, 1024)));
    const todo = [+m[1]], seen = new Set();
    while (todo.length) {
      const at = todo.shift();
      if (seen.has(at)) continue;
      seen.add(at);
      const lx = new Lexer(b, at + base), t = lx.next();
      let dict;
      if (t instanceof Op && t.v === 'xref') {
        for (;;) {
          const s = lx.next();
          if (typeof s !== 'number') { if (s.v !== 'trailer') throw new Error('xref'); break; }
          const n = lx.next();
          for (let i = 0; i < n; i++) { const off = lx.next(); lx.next(); const k = lx.next(); if (!(k instanceof Op)) throw new Error('xref'); if (!this.xref.has(s + i)) this.xref.set(s + i, k.v === 'n' ? { off: off + base } : null); }
        }
        dict = lx.next(true);
        if (dict.get('XRefStm')) todo.push(dict.get('XRefStm'));
      } else {
        const st = await this.objectAt(at + base);
        dict = st.dict;
        const data = await this.data(st), w = dict.get('W'), idx = dict.get('Index') || [0, dict.get('Size')], len = w[0] + w[1] + w[2];
        let p = 0;
        const read = (n) => { let v = 0; while (n--) v = v * 256 + (data[p++] || 0); return v; };
        for (let i = 0; i < idx.length; i += 2) for (let k = 0; k < idx[i + 1] && p + len <= data.length; k++) {
          const type = w[0] ? read(w[0]) : 1, x = read(w[1]), y = read(w[2]), n = idx[i] + k;
          if (!this.xref.has(n)) this.xref.set(n, type === 1 ? { off: x + base } : type === 2 ? { in: x, i: y } : null);
        }
      }
      for (const [k, v] of dict) if (!this.trailer.has(k)) this.trailer.set(k, v);
      if (typeof dict.get('Prev') === 'number') todo.push(dict.get('Prev'));
    }
  }

  /** 교차 참조표가 깨졌을 때: 파일 전체에서 "번호 0 obj"를 찾아 다시 만든다 */
  async rebuild() {
    this.xref.clear(); this.cache.clear(); this.trailer = new Map();
    const { b } = this;
    for (let i = find(b, 'obj'); i >= 0; i = find(b, 'obj', i + 3)) {
      const m = /(?:^|[^\d])(\d+)\s+\d+\s+$/.exec(latin(b.subarray(Math.max(0, i - 24), i)));
      if (m) this.xref.set(+m[1], { off: i - (m[0].length - m[0].indexOf(m[1])) });
    }
    for (const n of [...this.xref.keys()]) {
      const o = await this.get(new Ref(n)).catch(() => null), d = o instanceof Stream ? o.dict : o;
      if (!(d instanceof Map)) continue;
      const type = d.get('Type')?.v;
      if (type === 'Catalog') this.trailer.set('Root', new Ref(n));
      if (type === 'XRef' && d.get('Encrypt')) this.trailer.set('Encrypt', d.get('Encrypt'));
      if (type === 'ObjStm') { const lx = new Lexer(await this.data(o)); for (let i = 0; i < d.get('N'); i++) { const k = lx.next(); lx.next(); if (typeof k === 'number' && !this.xref.get(k)) this.xref.set(k, { in: n, i }); } }
    }
    for (let i = find(b, 'trailer'); i >= 0; i = find(b, 'trailer', i + 7)) { const d = new Lexer(b, i + 7).next(true); if (d instanceof Map) for (const [k, v] of d) if (k !== 'Root' || !this.trailer.has(k)) this.trailer.set(k, v); }
    if (!this.trailer.has('Root')) for (const n of this.xref.keys()) { const o = await this.get(new Ref(n)).catch(() => null); if (o instanceof Map && o.get('Type')?.v === 'Catalog') this.trailer.set('Root', new Ref(n)); }
  }

  async objectAt(off, want, hops = 0) {
    const { b } = this, lx = new Lexer(b, off), n = lx.next(); lx.next();
    const kw = lx.next();
    if (!(kw instanceof Op) || kw.v !== 'obj' || (want != null && n !== want)) throw new Error('객체 위치가 다름');
    const v = lx.next(true), at = lx.p, k = lx.next();
    if (!(v instanceof Map) || !(k instanceof Op) || k.v !== 'stream') { lx.p = at; return v instanceof Op ? null : v; }
    let s = lx.p;
    if (b[s] === 13) s++; if (b[s] === 10) s++;
    let len = v.get('Length');
    if (len instanceof Ref) len = await this.get(len, hops + 1).catch(() => null); // 길이가 자기 자신을 가리키는 깨진 파일은 hops에서 멈춘다
    const okEnd = (e) => { const x = new Lexer(b, e).next(); return x instanceof Op && x.v === 'endstream'; };
    let e = s + len;
    if (typeof len !== 'number' || e > b.length || !okEnd(e)) { e = find(b, 'endstream', s); if (e < 0) e = b.length; }
    return new Stream(v, b.subarray(s, e));
  }

  /** 참조를 따라가 실제 값을 돌려준다 */
  async get(v, hops = 0) {
    if (!(v instanceof Ref)) return v;
    if (hops > 20) return null;
    if (this.cache.has(v.n)) return this.cache.get(v.n);
    const x = this.xref.get(v.n);
    let o = null;
    if (x?.off != null) o = await this.objectAt(x.off, v.n, hops);
    else if (x) {
      const box = await this.get(new Ref(x.in), hops + 1);
      if (box instanceof Stream) {
        if (!box.objs) {
          const data = await this.data(box), lx = new Lexer(data), first = await this.get(box.dict.get('First')), at = new Map();
          for (let i = 0; i < box.dict.get('N'); i++) { const n = lx.next(); at.set(n, lx.next()); }
          box.objs = { data, first, at };
        }
        if (box.objs.at.has(v.n)) o = new Lexer(box.objs.data, box.objs.first + box.objs.at.get(v.n)).next(true);
        if (o instanceof Op) o = null;
      }
    }
    if (o instanceof Ref) o = await this.get(o, hops + 1);
    this.cache.set(v.n, o);
    return o;
  }
  /** 사전에서 값을 꺼낸다 */
  async of(d, k) { return d instanceof Map ? (await this.get(d.get(k))) ?? null : null; }

  async data(st) {
    let b = st.bytes;
    const list = async (k, k2) => { const v = await this.get(st.dict.get(k) ?? st.dict.get(k2)); return Array.isArray(v) ? Promise.all(v.map((x) => this.get(x))) : v == null ? [] : [v]; };
    const filters = await list('Filter', 'F'), parms = await list('DecodeParms', 'DP');
    for (let i = 0; i < filters.length; i++) {
      const p = parms[i] instanceof Map ? new Map(await Promise.all([...parms[i]].map(async ([k, v]) => [k, await this.get(v)]))) : new Map();
      switch (filters[i]?.v) {
        case 'FlateDecode': case 'Fl': b = predictor(await inflate(b), p); break;
        case 'LZWDecode': case 'LZW': b = predictor(lzw(b, p.get('EarlyChange') ?? 1), p); break;
        case 'ASCII85Decode': case 'A85': b = ascii85(b); break;
        case 'ASCIIHexDecode': case 'AHx': b = new Lexer(Uint8Array.from([60, ...b, 62])).hexStr(); break;
        case 'RunLengthDecode': case 'RL': b = runLength(b); break;
        default: throw new Error('지원하지 않는 압축 ' + filters[i]?.v);
      }
    }
    return b;
  }

  /** 쪽 목록. 부모에서 물려받는 Resources를 채워 둔다 */
  async pages() {
    if (this.list) return this.list;
    const out = [], seen = new Set();
    const walk = async (ref, res) => {
      if (ref instanceof Ref) { if (seen.has(ref.n)) return; seen.add(ref.n); }
      const d = await this.get(ref);
      if (!(d instanceof Map)) return;
      const own = (await this.of(d, 'Resources')) || res, kids = await this.of(d, 'Kids');
      if (Array.isArray(kids)) for (const k of kids) await walk(k, own); else out.push({ dict: d, res: own });
    };
    await walk((await this.get(this.trailer.get('Root')))?.get('Pages'), null);
    if (out.length) this.list = out;
    return out;
  }
}
