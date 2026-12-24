/* zip을 풀어 [{ name, bytes }]로 돌려준다. 브라우저와 Node에서 같이 동작한다. 4 GB가 넘는 zip(ZIP64)과 암호 zip은 읽지 않는다. */
export const isZip = (b) => b.length > 3 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;

export async function unzip(bytes, want = () => true) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('zip 파일이 잘렸거나 zip이 아닙니다');
  const count = dv.getUint16(end + 10, true);
  let p = dv.getUint32(end + 16, true);
  if (count === 0xffff || p === 0xffffffff) throw new Error('ZIP64 형식은 읽지 못합니다. 압축을 풀어서 넣어 주세요');
  const out = [];
  // 한국어 Windows에서 만든 zip은 파일 이름이 CP949일 수 있다
  const nameOf = (b) => { for (const enc of ['utf-8', 'euc-kr']) { try { return new TextDecoder(enc, { fatal: true }).decode(b); } catch { /* 다음 인코딩 */ } } return new TextDecoder().decode(b); };
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip 목록이 깨졌습니다');
    const flag = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = nameOf(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || !want(name)) continue;
    if (flag & 1) throw new Error('암호가 걸린 zip은 읽지 못합니다');
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.push({ name, bytes: data });
    else if (method === 8) out.push({ name, bytes: new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) });
    else throw new Error(`${name}: 지원하지 않는 압축 방식 ${method}`);
  }
  return out;
}
