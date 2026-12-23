/* 읽는 부분: PDF·텍스트. 규격은 trace/README.md.
   text.mjs = 문자 인코딩과 문단, pdf.mjs = PDF 파일 구조, pdf-text.mjs = 쪽의 글자와 문단, structure.mjs = 날짜 줄·제목·발언자 */
import { readText } from './text.mjs';
import { readPdf } from './pdf-text.mjs';
import { toRecords } from './structure.mjs';

const isPdf = (f) => /\.pdf$/i.test(f.name) || String.fromCharCode(...f.bytes.subarray(0, 5)) === '%PDF-';
const isText = (f) => /\.(txt|text|md|markdown)$/i.test(f.name);
const some = (a) => a.slice(0, 5).join(', ') + (a.length > 5 ? ' 등' : '');

export default {
  id: 'document',
  ready: true,
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {boolean} 이 형식이 맞는지 */
  detect(files) { return files.some((f) => isPdf(f) || isText(f)); },
  /** @param {{name: string, bytes: Uint8Array}[]} files  @returns {Promise<object>} 공통 목록 (schema/records.schema.json) */
  async read(files) {
    const mine = files.filter((f) => isPdf(f) || isText(f)), records = [], warnings = [];
    if (!mine.length) throw new Error('PDF나 텍스트 파일이 없습니다');
    for (const f of mine) {
      const pdf = isPdf(f), at = mine.length > 1 ? f.name + ': ' : '';
      const markdown = !pdf && /\.(md|markdown)$/i.test(f.name);
      const { blocks, problems } = pdf ? await readPdf(f.bytes) : readText(f.bytes, markdown);
      const got = toRecords(f.name, blocks, markdown);
      for (const r of got.records) records.push({ ...r, id: 'r' + (records.length + 1) });
      if (got.unreadable.length) warnings.push({ code: 'time-unreadable', count: got.unreadable.length, message: `${at}날짜로 읽을 수 없는 날짜 줄이 ${got.unreadable.length}개 있습니다: ${some(got.unreadable)}` });
      for (const p of problems) warnings.push({ ...p, message: at + p.message });
    }
    return { format: 'trace-records', version: 1, source: { reader: 'document', files: mine.map((f) => f.name) }, records, warnings };
  },
};
