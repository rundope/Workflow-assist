/* 바이트 → 글자. BOM이 있으면 따르고, 없으면 UTF-8과 CP949(euc-kr) 가운데 깨진 글자가 적은 쪽을 쓴다. */
const bad = (s) => s.split('\uFFFD').length - 1;

/** @returns {{text: string, broken: number}} broken = 깨진 글자가 있는 줄 수 */
export function decode(bytes) {
  const as = (label) => new TextDecoder(label).decode(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: lines(as('utf-16le')), broken: 0 };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: lines(as('utf-16be')), broken: 0 };
  try { return { text: lines(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), broken: 0 }; } catch { /* UTF-8이 아니거나 일부가 깨짐 */ }
  const utf8 = as('utf-8'), korean = as('euc-kr');
  const text = lines(bad(korean) < bad(utf8) ? korean : utf8);
  return { text, broken: text.split('\n').filter((l) => l.includes('\uFFFD')).length };
}

/* 줄 끝을 \n 하나로 맞춘다. \n이 하나도 없는 파일만 \r을 줄 끝으로 본다. */
const lines = (s) => (s.includes('\n') ? s.replace(/\r\n/g, '\n') : s.replace(/\r/g, '\n'));
