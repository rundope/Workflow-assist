import { readFile } from 'node:fs/promises';
export async function loadSchemas() {
  const docs = {};
  for (const f of ['records.schema.json', 'bundles.schema.json', 'criteria.schema.json', 'draft.schema.json']) docs[f] = JSON.parse(await readFile(new URL('../schema/' + f, import.meta.url), 'utf8'));
  return docs;
}
