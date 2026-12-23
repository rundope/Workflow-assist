/* Claude와 ChatGPT export 읽는 부분이 같이 쓰는 검사. 브라우저에서 그대로 동작한다. */
const base = (name) => name.split(/[\\/]/).pop(), folder = (name) => name.slice(0, name.length - base(name).length);

/** 같은 대화가 여러 번 들어 있을 때(나뉜 파일, 두 번 받은 export) 남길 것을 정한다. 가장 늦게 고친 것, 같으면 뒤에 있는 것.
 *  list = [{ id, at }] (ID가 없으면 견주지 않음, at은 숫자).  @returns {Set<number>} 뺄 자리 */
export function olderCopies(list) {
  const keep = new Map(), drop = new Set();
  list.forEach(({ id, at }, i) => {
    if (!id) return;
    const k = keep.get(id);
    if (k === undefined) { keep.set(id, i); return; }
    const newer = (Number.isFinite(at) ? at : -Infinity) >= (Number.isFinite(list[k].at) ? list[k].at : -Infinity);
    drop.add(newer ? k : i);
    if (newer) keep.set(id, i);
  });
  return drop;
}

/** 나뉜 대화 파일(conversations-000.json, -001…) 가운데 없는 것. 번호가 비었거나 export_manifest.json에 이름이 있는데 파일이 없을 때.
 *  마지막 파일이 빠지고 manifest도 없으면 알 수 없다. */
export function missingParts(files) {
  const have = new Map(), lost = new Set();
  for (const f of files) {
    const m = /^conversations-(\d+)\.json$/i.exec(base(f.name));
    if (m) { const d = folder(f.name); have.set(d, [...(have.get(d) || []), { n: +m[1], width: m[1].length }]); }
  }
  for (const [d, parts] of have) {
    const nums = new Set(parts.map((p) => p.n));
    for (let n = 0; n < Math.max(...nums); n++) if (!nums.has(n)) lost.add(`${d}conversations-${String(n).padStart(parts[0].width, '0')}.json`);
  }
  const names = new Set(files.map((f) => f.name.toLowerCase()));
  for (const f of files) if (/^export_manifest\.json$/i.test(base(f.name))) {
    for (const [name] of new TextDecoder().decode(f.bytes).matchAll(/\bconversations(?:-\d+)?\.json\b/gi)) if (!names.has((folder(f.name) + name).toLowerCase())) lost.add(folder(f.name) + name);
  }
  return [...lost].sort();
}

/** 이름으로 보아 대화가 들어 있을 만한데 읽지 않은 파일. shared_conversations.json은 공유 링크 목록이라 뺀다 */
export const unreadChats = (files, used) => files.map((f) => f.name).filter((n) => !used.includes(n) && /\.json$/i.test(n) && !/^\./.test(base(n)) && /chats?\b|chats?[_-]|conversation/i.test(n) && !/^shared_conversations/i.test(base(n)));

/** 위 두 가지를 알림으로 */
export function fileWarnings(files, used) {
  const lost = missingParts(files), left = unreadChats(files, used), some = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? ' 등' : '');
  return [
    ...(lost.length ? [{ code: 'file-missing', count: lost.length, message: `나뉜 대화 파일 ${lost.length}개가 없습니다. 그 안의 대화는 목록에 없습니다: ${some(lost)}` }] : []),
    ...(left.length ? [{ code: 'file-skipped', count: left.length, message: `대화가 들어 있을 수 있지만 형식을 몰라 읽지 않은 파일 ${left.length}개: ${some(left)}` }] : []),
  ];
}
