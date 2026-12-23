/* 읽는 부분: ChatGPT 대화 export. 규격은 trace/README.md. 아직 만들지 않은 틀이다. */
export default {
  id: 'chatgpt',
  ready: false, // 다 만들면 true로 바꾼다
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {boolean} 이 형식이 맞는지 */
  detect(files) { return false; },
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {Promise<object>} 공통 목록 (schema/records.schema.json) */
  async read(files) { throw new Error('아직 만들지 않았습니다: chatgpt'); },
};
