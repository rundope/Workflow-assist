/* 읽는 부분: ChatGPT 대화 export. 규격은 trace/README.md.
   대화 하나는 mapping 안의 메시지들이 parent로 이어진 나무 모양이다. current_node에서 위로 올라간 길 하나만 펼친다. */
import { fileWarnings, olderCopies } from '../../lib/exports.mjs';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' && v ? v : null);
const base = (name) => name.split(/[\\/]/).pop();
const isConversation = (c) => isObj(c) && isObj(c.mapping);
const parse = (f) => { const j = JSON.parse(new TextDecoder().decode(f.bytes)); return Array.isArray(j) ? j : [j]; };

/* conversations.json, conversations-000.json… 이 이름이 없으면(이름을 바꾼 파일) 모든 json을 본다.
   점으로 시작하는 파일은 macOS가 zip에 끼워 넣는 것이라 뺀다. */
function candidates(files) {
  const json = files.filter((f) => /^[^.].*\.json$/i.test(base(f.name)));
  const named = json.filter((f) => /^conversations(?![a-z])/i.test(base(f.name)));
  return named.length ? named : json;
}

/* 길 하나를 고른다. path = 위에서 아래로 노드 ID, fallback = current_node를 쓰지 못했는지 */
function choosePath(c) {
  const ids = Object.keys(c.mapping), has = (id) => typeof id === 'string' && Object.hasOwn(c.mapping, id);
  const parent = new Map(), byChildren = new Map();
  // 예전 파일에는 children도 있다. parent가 없거나 끊긴 노드에만 쓴다
  for (const id of ids) for (const k of [].concat(c.mapping[id]?.children ?? [])) if (has(k) && !byChildren.has(k)) byChildren.set(k, id);
  for (const id of ids) { const p = c.mapping[id]?.parent; parent.set(id, has(p) ? p : byChildren.get(id) ?? p ?? null); }
  const climb = (id) => {
    const path = [], seen = new Set();
    while (has(id) && !seen.has(id)) { seen.add(id); path.push(id); id = parent.get(id); }
    return { path: path.reverse(), broken: id !== null };
  };
  if (has(c.current_node)) { const r = climb(c.current_node); if (!r.broken) return { path: r.path, fallback: false }; }
  // 가장 늦은 끝 메시지. 끝에 시간이 없으면 바로 위의 시간을 비교에만 쓴다. 같으면 파일에서 뒤에 있는 것
  const inner = new Set(parent.values());
  let best = { path: [], at: -Infinity };
  const leaves = ids.filter((id) => !inner.has(id));
  for (const id of leaves.length ? leaves : ids.slice(-1)) {
    const { path } = climb(id);
    const at = path.map((k) => c.mapping[k]?.message?.create_time).findLast((t) => typeof t === 'number') ?? -Infinity;
    if (at >= best.at) best = { path, at };
  }
  return { path: best.path, fallback: true };
}

/* create_time은 epoch 초. 초로 읽어 연도가 네 자리를 넘으면(밀리초 등) 고치지 않고 읽을 수 없는 시간으로 둔다 */
function readTime(v) {
  if (v === null || v === undefined) return { time: null, timeText: null, timeFrom: null };
  const d = typeof v === 'number' ? new Date(Math.round(v * 1000)) : new Date(NaN);
  const ok = !Number.isNaN(d.getTime()) && /^\d{4}-/.test(d.toISOString());
  return { time: ok ? d.toISOString() : null, timeText: typeof v === 'string' ? v : JSON.stringify(v), timeFrom: ok ? 'self' : null };
}

const pointersOf = (p) => (str(p.asset_pointer) ? [p.asset_pointer] : Object.values(p).filter((v) => isObj(v) && str(v.asset_pointer)).map((v) => v.asset_pointer));

function readContent(m) {
  const texts = [], pointers = [];
  let unknown = 0;
  for (const p of Array.isArray(m.content.parts) ? m.content.parts : []) {
    if (typeof p === 'string') texts.push(p);
    else if (isObj(p) && typeof p.text === 'string') texts.push(p.text); // text, audio_transcription(음성을 받아쓴 글)
    else if (isObj(p) && pointersOf(p).length) pointers.push(...pointersOf(p)); // 그림, 음성. 음성은 한 겹 안에 들어 있다
    else unknown++;
  }
  // 올린 그림은 parts와 metadata.attachments 양쪽에 나온다. 파일 ID가 같으면 하나로 합치고 파일 이름을 쓴다
  const rest = (Array.isArray(m.metadata?.attachments) ? m.metadata.attachments : []).filter(isObj);
  const attachments = pointers.map((ptr) => {
    const fileId = ptr.split('://').pop().split('#')[0], i = rest.findIndex((a) => a.id === fileId);
    return { name: (i < 0 ? null : str(rest.splice(i, 1)[0].name)) ?? ptr, text: null };
  });
  for (const a of rest) attachments.push({ name: str(a.name) ?? str(a.id), text: null });
  return { text: texts.filter(Boolean).join('\n'), attachments, unknown };
}

const isShown = (m) => ['user', 'assistant'].includes(m.author?.role)
  && ['text', 'multimodal_text'].includes(m.content?.content_type)
  && (m.recipient ?? 'all') === 'all' // 도구에게 보낸 글은 화면에 나오지 않는다
  && !m.metadata?.is_visually_hidden_from_conversation;

export default {
  id: 'chatgpt',
  ready: true,
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {boolean} 이 형식이 맞는지 */
  detect(files) {
    return candidates(files).some((f) => { try { return parse(f).some(isConversation); } catch { return false; } });
  },
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {Promise<object>} 공통 목록 (schema/records.schema.json) */
  async read(files) {
    const records = [], used = [];
    const n = { branch: 0, fallback: 0, hidden: 0, junk: 0, empty: 0, noText: 0, badTime: 0 };
    const sorted = candidates(files).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })), chats = [];
    for (const f of sorted) {
      let list;
      try { list = parse(f); } catch {
        // 나뉜 파일 하나가 깨졌는데 나머지만 읽고 넘어가면 대화가 빠진 것을 알 수 없다
        if (/^conversations(?![a-z])/i.test(base(f.name))) throw new Error(`${f.name}: JSON을 읽을 수 없습니다(잘렸거나 깨짐)`);
        continue;
      }
      if (!list.some(isConversation)) continue;
      used.push(f.name);
      for (const c of list) { if (isConversation(c)) chats.push({ f, c }); else n.junk++; }
    }
    const drop = olderCopies(chats.map(({ c }) => ({ id: str(c.conversation_id) ?? str(c.id), at: Number(c.update_time) })));
    for (const [i, { f, c }] of chats.entries()) {
      if (drop.has(i)) continue;
      const { path, fallback } = choosePath(c), onPath = new Set(path);
      let omitted = 0;
      for (const id of [...path, ...Object.keys(c.mapping).filter((k) => !onPath.has(k))]) {
        const m = c.mapping[id]?.message;
        if (m === null || m === undefined) continue; // 나무의 뿌리
        if (!isObj(m)) { n.junk++; continue; }
        if (!isShown(m)) { n.hidden++; continue; }
        if (!onPath.has(id)) { omitted++; continue; }
        const { text, attachments, unknown } = readContent(m);
        n.junk += unknown;
        if (!text && !attachments.length) { if (!unknown) n.empty++; continue; }
        const t = readTime(m.create_time);
        if (t.timeText !== null && t.time === null) n.badTime++;
        n.noText += attachments.length;
        records.push({
          id: 'r' + (records.length + 1), ...t,
          speaker: str(m.author.name) ?? m.author.role, role: m.author.role,
          text, heading: null, attachments,
          where: { file: f.name, part: str(c.conversation_id) ?? str(c.id), partTitle: str(c.title), item: str(m.id) ?? id, page: null, line: null, lineEnd: null },
        });
      }
      n.branch += omitted;
      if (omitted && fallback) n.fallback++;
    }
    if (!used.length) throw new Error('ChatGPT 대화 파일(conversations.json)을 찾을 수 없습니다');
    const warnings = [
      ['duplicate-omitted', drop.size, `같은 대화가 여러 번 들어 있어 가장 늦게 고친 것만 남기고 ${drop.size}개를 뺐습니다`],
      ['branch-omitted', n.branch, `고쳐 쓰거나 다시 만들어 갈라진 다른 가지의 메시지 ${n.branch}개를 뺐습니다` + (n.fallback ? ` (대화 ${n.fallback}개는 마지막으로 본 가지를 알 수 없어 가장 늦은 가지를 골랐습니다)` : '')],
      ['hidden-omitted', n.hidden, `화면에 보이지 않는 메시지(생각 과정, 도구, 숨은 메시지) ${n.hidden}개를 뺐습니다`],
      ['junk-skipped', n.junk + n.empty, `대화로 읽을 수 없는 값 ${n.junk}개와 내용이 빈 메시지 ${n.empty}개를 건너뛰었습니다`],
      ['attachment-no-text', n.noText, `내용이 들어 있지 않은 첨부가 ${n.noText}개 있습니다`],
      ['time-unreadable', n.badTime, `읽을 수 없는 시간이 ${n.badTime}개 있습니다`],
    ].filter((w) => w[1]).map(([code, count, message]) => ({ code, count, message }));
    warnings.unshift(...fileWarnings(files, used));
    return { format: 'trace-records', version: 1, source: { reader: 'chatgpt', files: used }, records, warnings };
  },
};
