/* 읽는 부분 등록. 네 개가 이미 등록되어 있으므로 각 읽는 부분을 만들 때 이 파일은 고치지 않는다.
   document는 다른 형식이 아닐 때 받는 자리라 맨 뒤에 둔다. */
import claude from './claude/reader.mjs';
import chatgpt from './chatgpt/reader.mjs';
import kakaotalk from './kakaotalk/reader.mjs';
import document from './document/reader.mjs';

export const READERS = [claude, chatgpt, kakaotalk, document];
export const pickReader = (files) => READERS.find((r) => r.ready && r.detect(files)) || null;
