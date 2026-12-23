/* PDF 글꼴: 글자 코드 → 유니코드와 너비. 어떤 글자인지 알 수 없는 코드는 text를 null로 돌려준다(짐작하지 않는다). */
import { Lexer, Name, Op, Stream, latin } from './pdf.mjs';

const ASCII = 'space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde'.split(' ');
const LATIN1 = 'exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot sfthyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis'.split(' ');
const MORE = 'quoteleft ‘ quoteright ’ quotedblleft “ quotedblright ” quotesinglbase ‚ quotedblbase „ endash – emdash — bullet • ellipsis … dagger † daggerdbl ‡ perthousand ‰ guilsinglleft ‹ guilsinglright › fraction ⁄ florin ƒ Euro € trademark ™ minus − fi fi fl fl ff ff ffi ffi ffl ffl dotlessi ı lslash ł Lslash Ł oe œ OE Œ scaron š Scaron Š zcaron ž Zcaron Ž Ydieresis Ÿ circumflex ˆ tilde ˜ caron ˇ breve ˘ dotaccent ˙ ring ˚ ogonek ˛ hungarumlaut ˝ nbspace \u00a0 Alpha Α Beta Β Gamma Γ Delta Δ Epsilon Ε Zeta Ζ Eta Η Theta Θ Iota Ι Kappa Κ Lambda Λ Mu Μ Nu Ν Xi Ξ Omicron Ο Pi Π Rho Ρ Sigma Σ Tau Τ Upsilon Υ Phi Φ Chi Χ Psi Ψ Omega Ω alpha α beta β gamma γ delta δ epsilon ε epsilon1 ε zeta ζ eta η theta θ theta1 ϑ iota ι kappa κ lambda λ nu ν xi ξ omicron ο pi π rho ρ sigma σ sigma1 ς tau τ upsilon υ phi φ phi1 ϕ chi χ psi ψ omega ω lessequal ≤ greaterequal ≥ notequal ≠ approxequal ≈ infinity ∞ arrowright → arrowleft ← arrowup ↑ arrowdown ↓ arrowboth ↔ partialdiff ∂ summation ∑ product ∏ radical √ integral ∫ element ∈ proportional ∝ equivalence ≡ similar ∼ asteriskmath ∗ circlecopyrt © prime ′ gradient ∇ existential ∃ universal ∀ intersection ∩ union ∪ logicaland ∧ logicalor ∨ lessmuch ≪ greatermuch ≫ arrowdblright ⇒ angbracketleft ⟨ angbracketright ⟩ floorleft ⌊ floorright ⌋ Idotaccent İ scedilla ş Scedilla Ş gbreve ğ Gbreve Ğ'.split(' ');
const GLYPH = new Map();
ASCII.forEach((n, i) => GLYPH.set(n, String.fromCharCode(32 + i)));
LATIN1.forEach((n, i) => GLYPH.set(n, String.fromCharCode(161 + i)));
for (let i = 0; i < MORE.length; i += 2) GLYPH.set(MORE[i], MORE[i + 1]);
GLYPH.set('sfthyphen', '-');
function glyphText(name) {
  const n = name.split('.')[0];
  if (!n) return null;
  if (GLYPH.has(n)) return GLYPH.get(n);
  let m = /^uni((?:[0-9A-F]{4})+)$/.exec(n);
  if (m) return m[1].match(/.{4}/g).map((h) => String.fromCharCode(parseInt(h, 16))).join('');
  if ((m = /^u([0-9A-F]{4,6})$/.exec(n)) && parseInt(m[1], 16) < 0x110000) return String.fromCodePoint(parseInt(m[1], 16));
  if (n.includes('_')) { const p = n.split('_').map(glyphText); return p.includes(null) ? null : p.join(''); }
  return null;
}
const table = (enc) => { const d = new TextDecoder(enc); return Array.from({ length: 256 }, (_, i) => { const c = d.decode(Uint8Array.of(i)); return i < 32 || /[\u007f-\u009f]/.test(c) ? null : c; }); };
const lazy = (f) => { let v; return () => (v ??= f()); };
const WIN = lazy(() => Object.assign(table('windows-1252'), { 0xad: '-' })), MAC = lazy(() => table('macintosh'));
const STD = lazy(() => {
  const t = Array.from({ length: 256 }, (_, i) => (i > 31 && i < 127 ? String.fromCharCode(i) : null));
  const at = (from, names) => names.split(' ').forEach((n, i) => { if (n !== '-') t[from + i] = GLYPH.get(n); });
  t[39] = '’'; t[96] = '‘';
  at(0xa1, 'exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl - endash dagger daggerdbl periodcentered - paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand - questiondown');
  at(0xd0, 'emdash'); at(0xe1, 'AE - ordfeminine - - - - Lslash Oslash OE ordmasculine - - - - - ae - - - dotlessi - - lslash oslash oe germandbls');
  return t;
});
const SYM = lazy(() => {
  const t = Array.from({ length: 256 }, (_, i) => ('0123456789 .,:;()[]{}+=<>/%!?&|_'.includes(String.fromCharCode(i)) ? String.fromCharCode(i) : null));
  [...'ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ'].forEach((c, i) => { t[65 + i] = c; });
  [...'αβχδεφγηιϕκλμνοπθρστυϖωξψζ'].forEach((c, i) => { t[97 + i] = c; });
  return Object.assign(t, { 0x2d: '−', 0xa3: '≤', 0xa5: '∞', 0xae: '→', 0xb0: '°', 0xb1: '±', 0xb3: '≥', 0xb4: '×', 0xb7: '•', 0xb8: '÷', 0xb9: '≠', 0xbb: '≈' });
});
// Helvetica 너비. 너비가 적혀 있지 않은 기본 글꼴에만 쓴다(띄어쓰기 판단용)
const HELV = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);

const code = (b) => b.reduce((a, x) => a * 256 + x, 0);
const u16 = (b) => { let s = ''; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] * 256 + b[i + 1]); return s; };
function parseCMap(bytes) {
  const lx = new Lexer(bytes), map = { spaces: [], one: new Map(), ranges: [], cid: new Map(), cidRanges: [], use: null, vertical: false };
  let a = [];
  for (;;) {
    const t = lx.next();
    if (!(t instanceof Op)) { a.push(t); if (a.length > 5000) a = a.slice(-2000); continue; }
    if (t.v === '') break;
    if (t.v === 'usecmap') map.use = a.at(-1)?.v;
    if (t.v === 'def' && a.at(-2)?.v === 'WMode') map.vertical = a.at(-1) === 1;
    if (t.v === 'endcodespacerange') for (let i = 0; i + 1 < a.length; i += 2) map.spaces.push([a[i].length, code(a[i]), code(a[i + 1])]);
    if (t.v === 'endbfchar') for (let i = 0; i + 1 < a.length; i += 2) map.one.set(code(a[i]), a[i + 1] instanceof Name ? glyphText(a[i + 1].v) : u16(a[i + 1]));
    if (t.v === 'endbfrange') for (let i = 0; i + 2 < a.length; i += 3) {
      const lo = code(a[i]), hi = code(a[i + 1]), to = a[i + 2];
      if (Array.isArray(to)) to.forEach((x, k) => { if (lo + k <= hi) map.one.set(lo + k, x instanceof Name ? glyphText(x.v) : u16(x)); });
      else map.ranges.push([lo, hi, u16(to)]);
    }
    if (t.v === 'endcidchar') for (let i = 0; i + 1 < a.length; i += 2) map.cid.set(code(a[i]), a[i + 1]);
    if (t.v === 'endcidrange') for (let i = 0; i + 2 < a.length; i += 3) map.cidRanges.push([code(a[i]), code(a[i + 1]), a[i + 2]]);
    a = [];
  }
  return map;
}
function unicode(map, c) {
  let s = map.one.get(c);
  if (s === undefined) { const r = map.ranges.find((x) => c >= x[0] && c <= x[1]); if (r && r[2]) s = r[2].slice(0, -1) + String.fromCharCode(r[2].charCodeAt(r[2].length - 1) + c - r[0]); }
  return s;
}
const clean = (s) => { // 쓸 수 없는 값은 null. Word가 글머리표에 쓰는 Symbol 글꼴 자리(U+F0B7, U+F0A7)만 보통 기호로 바꾼다
  if (s == null || s === '' || /[\0\uFFFD\uFFFE\uFFFF]/.test(s)) return null;
  return s.replace(/\uF0B7/g, '•').replace(/\uF0A7/g, '▪').replace(/[\t\r\n\u00a0]/g, ' ').replace(/[\u0001-\u001f\u007f-\u009f]/g, '');
};

// 미리 정해진 CJK 인코딩: 코드 자체가 문자 코드라서 글자표 없이도 읽을 수 있다
const LEGACY = [[/^(KSC-EUC|KSCms-UHC)/, 'euc-kr'], [/^(90ms|90msp|83pv|90pv|Add)-RKSJ/, 'shift_jis'], [/^(GBK|GB-EUC|GBKp|GBK2K|GBpc-EUC)/, 'gb18030'], [/^(ETen-B5|B5pc|ETenms-B5|HKscs-B5)/, 'big5'], [/^EUC/, 'euc-jp']];

/** Type 1 글꼴 파일 앞부분에 글자 배치가 글로 적혀 있으면 읽는다(예전 TeX 문서) */
function type1Encoding(s) {
  if (/\/Encoding\s+StandardEncoding\b/.test(s)) return STD();
  const t = new Array(256).fill(null), all = [...s.matchAll(/dup\s+(\d+)\s*\/(\S+)\s+put\b/g)];
  for (const [, c, n] of all) if (c < 256 && n !== '.notdef') t[c] = glyphText(n);
  return all.length ? t : null;
}

export async function loadFont(pdf, dict) {
  const sub = (await pdf.of(dict, 'Subtype'))?.v, base = (await pdf.of(dict, 'BaseFont'))?.v || '';
  const tu = await pdf.of(dict, 'ToUnicode'), map = tu instanceof Stream ? parseCMap(await pdf.data(tu)) : null;
  const enc = await pdf.of(dict, 'Encoding');
  if (sub === 'Type0') {
    const cid = await pdf.get((await pdf.of(dict, 'DescendantFonts'))?.[0]);
    const own = enc instanceof Stream ? parseCMap(await pdf.data(enc)) : null, name = enc?.v || own?.use || '';
    const legacy = LEGACY.find((x) => x[0].test(name))?.[1], ucs2 = /-(UCS2|UTF16)-/.test(name), utf8 = /-UTF8-/.test(name);
    const dec = legacy && new TextDecoder(legacy, { fatal: true });
    const dw = (await pdf.of(cid, 'DW')) ?? 1000, w = new Map(), W = (await pdf.of(cid, 'W')) || [];
    for (let i = 0; i < W.length;) {
      const a = await pdf.get(W[i]), b = await pdf.get(W[i + 1]);
      if (Array.isArray(b)) { for (let k = 0; k < b.length; k++) w.set(a + k, await pdf.get(b[k])); i += 2; } else { const v = await pdf.get(W[i + 2]); for (let c = a; c <= b && c - a < 65536; c++) w.set(c, v); i += 3; }
    }
    const cidOf = (c) => own ? own.cid.get(c) ?? (() => { const r = own.cidRanges.find((x) => c >= x[0] && c <= x[1]); return r ? r[2] + c - r[0] : c; })() : c;
    const half = !/^Identity/.test(name) && !own; // 미리 정해진 인코딩은 코드와 너비 표의 번호가 다르다. 영문·숫자는 모든 CJK 글자 모음에서 번호가 코드 - 31이다
    return {
      vertical: /(^|-)V$/.test(name) || !!own?.vertical,
      decode(bytes) {
        const out = [];
        for (let i = 0; i < bytes.length;) {
          let n = 2;
          if (own?.spaces.length) { n = 0; for (let k = 1; k <= 4 && !n; k++) { const c = code(bytes.subarray(i, i + k)); if (own.spaces.some((s) => s[0] === k && c >= s[1] && c <= s[2])) n = k; } n ||= Math.min(...own.spaces.map((s) => s[0])); }
          else if (legacy) n = bytes[i] < 0x81 || (legacy === 'shift_jis' && bytes[i] > 0x9f && bytes[i] < 0xe0) ? 1 : 2;
          else if (utf8) n = bytes[i] < 0x80 ? 1 : bytes[i] < 0xe0 ? 2 : bytes[i] < 0xf0 ? 3 : 4;
          else if (ucs2 && /UTF16/.test(name) && bytes[i] >= 0xd8 && bytes[i] < 0xdc) n = 4;
          const part = bytes.subarray(i, i + n), c = code(part);
          let t = map ? unicode(map, c) : undefined;
          if (t == null) { if (ucs2) t = u16(part); else if (utf8) t = new TextDecoder().decode(part); else if (legacy) { try { t = dec.decode(part); } catch { t = null; } } }
          out.push({ text: clean(t), w: half ? (c < 128 ? w.get(c - 31) ?? 500 : n === 1 ? 500 : dw) : w.get(cidOf(c)) ?? dw, space: n === 1 && c === 32 });
          i += n;
        }
        return out;
      },
    };
  }
  // 한 바이트 글꼴
  const desc = await pdf.of(dict, 'FontDescriptor'), flags = (await pdf.of(desc, 'Flags')) || 0;
  const embedded = desc && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => desc.get(k)), named = (e) => ({ WinAnsiEncoding: WIN, MacRomanEncoding: MAC, StandardEncoding: STD })[e]?.();
  const symbol = /Symbol/.test(base) && !embedded, dingbats = /Dingbats|Wingdings|Webdings/i.test(base);
  const baseEnc = enc instanceof Map ? (await pdf.of(enc, 'BaseEncoding'))?.v : enc?.v;
  // 글꼴 안에만 글자 배치가 있는 경우(기호 글꼴)는 추측하지 않는다
  const inner = !map && !named(baseEnc) && (await pdf.of(desc, 'FontFile')), builtin = inner instanceof Stream && type1Encoding(latin((await pdf.data(inner)).subarray(0, 65536)));
  const t = (symbol ? SYM() : named(baseEnc) || builtin || (sub !== 'Type3' && !dingbats && (!embedded || flags & 32) ? STD() : new Array(256).fill(null))).slice();
  if (dingbats && !map && !builtin) t.fill(null);
  if (enc instanceof Map) { let c = 0; for (const x of (await pdf.of(enc, 'Differences')) || []) { const v = await pdf.get(x); if (typeof v === 'number') c = v; else if (v instanceof Name) t[c++] = v.v === '.notdef' ? null : glyphText(v.v); } }
  const first = (await pdf.of(dict, 'FirstChar')) ?? 0, widths = await Promise.all(((await pdf.of(dict, 'Widths')) || []).map((x) => pdf.get(x)));
  const missing = (await pdf.of(desc, 'MissingWidth')) ?? 0, fm = sub === 'Type3' ? (await pdf.of(dict, 'FontMatrix')) || [0.001] : [0.001];
  const mono = /Courier/.test(base);
  return {
    vertical: false,
    decode: (bytes) => Array.from(bytes, (c) => ({
      text: clean((map && unicode(map, c)) ?? t[c]),
      w: widths.length ? (widths[c - first] ?? missing) * fm[0] * 1000 : mono ? 600 : HELV[c - 32] ?? 556, space: c === 32,
    })),
  };
}
export const pdfString = (b) => (b[0] === 0xfe && b[1] === 0xff ? u16(b.subarray(2)) : b[0] === 0xef && b[1] === 0xbb ? new TextDecoder().decode(b) : latin(b));
