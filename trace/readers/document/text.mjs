/* 텍스트 파일 → 문단. UTF-8(BOM 포함), UTF-16, 한국어 Windows(CP949)를 읽는다. */
const jamo = (s) => s.replace(/[\u1100-\u11FF]+/g, (x) => x.normalize('NFC')); // Mac에서 풀어 쓴 한글(ㄱ+ㅏ)만 합친다

function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  for (const enc of ['utf-8', 'euc-kr']) { try { return new TextDecoder(enc, { fatal: true }).decode(b); } catch { /* 다음 인코딩 */ } }
  return new TextDecoder('utf-8').decode(b);
}

export function readText(bytes, markdown) {
  const lines = decode(bytes).split(/\r\n|\r|\n/), blocks = [], bad = [];
  let cur = null, fence = null;
  lines.forEach((raw, i) => {
    const no = i + 1;
    if (/[\uFFFD\0]/.test(raw)) { bad.push(no); cur = null; return; } // 깨진 줄은 내보내지 않고 알린다
    if (!raw.trim() && !fence) { cur = null; return; }
    // Markdown의 코드 구간과 맨 앞 정보 구간(---)은 통째로 한 문단으로 둔다
    const mark = !markdown ? null : /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1] || (/^---\s*$/.test(raw) && (fence === '---' || (i === 0 && lines.slice(1).some((l) => /^---\s*$/.test(l)))) ? '---' : null);
    if (mark && !fence) { fence = mark; cur = null; blocks.push(cur = { page: null, raw: true, lines: [] }); }
    else if (!cur) blocks.push(cur = { page: null, lines: [] });
    cur.lines.push({ text: jamo(raw), no });
    if (fence && mark && cur.lines.length > 1 && mark[0] === fence[0] && mark.length >= fence.length) { fence = null; cur = null; }
  });
  const problems = bad.length ? [{ code: 'line-unreadable', count: bad.length, message: `글자가 깨져 읽지 못한 줄이 ${bad.length}개 있습니다: ${bad.slice(0, 10).join(', ')}번째 줄${bad.length > 10 ? ' 등' : ''}` }] : [];
  return { blocks, problems };
}
