/* 읽는 부분: Claude 대화 export. 규격은 trace/README.md.
   원문을 고치거나 짐작하지 않는다. 뺀 것은 warnings에 개수로 남긴다. */

// 첫 메시지의 parent_message_uuid에 들어 있는 값. 실제 메시지를 가리키지 않는다.
const ROOT = '00000000-0000-4000-8000-000000000000';
const ROLES = new Map([['human', 'user'], ['assistant', 'assistant']]);
const HIDDEN = new Map([['thinking', '생각 과정'], ['redacted_thinking', '생각 과정'], ['tool_use', '도구'], ['tool_result', '도구']]);

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' && v !== '' ? v : null);
const arr = (v) => (Array.isArray(v) ? v : []);
const isChat = (v) => isObject(v) && Array.isArray(v.chat_messages);

// detect와 read가 큰 파일을 두 번 해석하지 않도록 결과를 기억한다. 읽을 수 없는 JSON은 undefined.
const parsed = new WeakMap();
function parse(file) {
  if (!/\.json$/i.test(file.name)) return undefined;
  if (!parsed.has(file.bytes)) {
    let value;
    try { value = JSON.parse(new TextDecoder().decode(file.bytes)); } catch { value = undefined; }
    parsed.set(file.bytes, value);
  }
  return parsed.get(file.bytes);
}
// 파일 이름이 아니라 내용의 모양으로 고른다(ChatGPT export에도 conversations.json이 있음).
const isExport = (file) => { const v = parse(file); return Array.isArray(v) && v.some(isChat); };

/** 원문 시간이 ISO 형식이고 실제로 있는 날짜일 때만 그대로 쓴다. */
function readTime(raw) {
  if (raw === undefined || raw === null || raw === '') return { time: null, timeText: null, timeFrom: null };
  const timeText = String(raw);
  const m = /^(\d{4})-(\d{2})-(\d{2})(T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(timeText);
  const day = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const ok = m && day.getUTCMonth() === m[2] - 1 && day.getUTCDate() === +m[3];
  return ok ? { time: timeText, timeText, timeFrom: 'self' } : { time: null, timeText, timeFrom: null };
}

/** 남길 메시지의 위치를 원문 흐름 순서로 돌려준다. 고쳐 쓰거나 다시 만들기 전의 가지는 빠진다. */
function mainPath(chat, messages) {
  const at = new Map();
  messages.forEach((m, i) => { if (str(m.uuid) && !at.has(m.uuid)) at.set(m.uuid, i); });
  // 부모 칸이 없거나(예전 파일) 부모가 파일에 없으면 파일에서 바로 앞 메시지에 잇는다. 버리면 앞부분이 통째로 빠진다.
  const parent = messages.map((m, i) => {
    const p = m.parent_message_uuid;
    if (p === ROOT) return -1;
    return at.has(p) && at.get(p) !== i ? at.get(p) : i - 1;
  });
  const hasChild = new Set(parent);
  const leaves = messages.map((_, i) => i).filter((i) => !hasChild.has(i));
  if (!leaves.length) return messages.map((_, i) => i); // 부모가 서로 물려 끝이 없는 깨진 파일

  let leaf = at.get(chat.current_leaf_message_uuid);
  if (leaf === undefined || hasChild.has(leaf)) {
    const when = (i) => { const { time } = readTime(messages[i].created_at); return time ? Date.parse(time) : -Infinity; };
    leaf = leaves.reduce((best, i) => (when(i) >= when(best) ? i : best));
  }
  const path = [], seen = new Set();
  for (let i = leaf; i >= 0 && !seen.has(i); i = parent[i]) { seen.add(i); path.push(i); }
  return path.reverse();
}

export default {
  id: 'claude',
  ready: true,

  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {boolean} 이 형식이 맞는지 */
  detect(files) { return files.some(isExport); },

  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {Promise<object>} 공통 목록 (schema/records.schema.json) */
  async read(files) {
    const used = files.filter(isExport);
    if (!used.length) throw new Error('Claude 대화 export(conversations.json)를 찾지 못했습니다');

    const records = [], hidden = new Map();
    let branches = 0, noText = 0, badTime = 0;
    // 이름은 conversations.json인데 JSON으로 읽히지 않는 파일도 뺀 것으로 센다.
    let junk = files.filter((f) => /(^|\/)conversations[^/]*\.json$/i.test(f.name) && parse(f) === undefined).length;

    for (const file of used) {
      parse(file).forEach((chat, c) => {
        if (!isChat(chat)) { junk++; return; }
        // 원래 자리(n)를 함께 들고 있어야 ID가 없는 메시지도 원문 위치를 가리킬 수 있다.
        const all = chat.chat_messages.map((m, n) => ({ m, n })).filter(({ m }) => isObject(m));
        junk += chat.chat_messages.length - all.length;
        const path = mainPath(chat, all.map(({ m }) => m));
        branches += all.length - path.length;

        for (const { m, n } of path.map((i) => all[i])) {
          const texts = [];
          let hiddenHere = 0;
          for (const block of arr(m.content)) {
            if (isObject(block) && block.type === 'text') { if (str(block.text)) texts.push(block.text); continue; }
            const kind = HIDDEN.get(block?.type) || '그 밖의 내용';
            hidden.set(kind, (hidden.get(kind) || 0) + 1);
            hiddenHere++;
          }
          // 숨긴 블록이 있으면 메시지의 text에는 그 자리 표시 문구가 섞이므로 쓰지 않는다.
          const text = texts.length || hiddenHere ? texts.join('\n\n') : str(m.text) || '';

          const attachments = [...arr(m.attachments), ...arr(m.files)].filter(isObject)
            .map((a) => ({ name: str(a.file_name), text: str(a.extracted_content) }));
          if (!text && !attachments.length) { if (!hiddenHere) junk++; continue; }
          noText += attachments.filter((a) => a.text === null).length;

          const when = readTime(m.created_at);
          if (when.timeText && !when.time) badTime++;
          records.push({
            id: 'r' + (records.length + 1),
            ...when,
            speaker: str(m.sender),
            role: ROLES.get(m.sender) || null,
            text,
            heading: null,
            attachments,
            where: {
              file: file.name, part: str(chat.uuid), partTitle: str(chat.name),
              item: str(m.uuid) || `[${c}].chat_messages[${n}]`,
              page: null, line: null, lineEnd: null,
            },
          });
        }
      });
    }

    const hiddenCount = [...hidden.values()].reduce((a, b) => a + b, 0);
    const warnings = [
      { code: 'branch-omitted', count: branches, message: `고쳐 쓰거나 다시 만들기 전의 메시지 ${branches}개를 뺐습니다` },
      { code: 'hidden-omitted', count: hiddenCount, message: `${[...hidden].map(([k, n]) => `${k} ${n}개`).join(', ')}를 뺐습니다` },
      { code: 'junk-skipped', count: junk, message: `대화가 아니거나 내용이 없는 값 ${junk}개를 건너뛰었습니다` },
      { code: 'attachment-no-text', count: noText, message: `내용이 들어 있지 않은 첨부가 ${noText}개 있습니다` },
      { code: 'time-unreadable', count: badTime, message: `읽을 수 없는 시간이 ${badTime}개 있습니다` },
    ].filter((w) => w.count > 0);

    return {
      format: 'trace-records', version: 1,
      source: { reader: 'claude', files: [...new Set(used.map((f) => f.name))] },
      records, warnings,
    };
  },
};
