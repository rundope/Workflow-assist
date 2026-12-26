# 시험 자료 1: Scott's Last Expedition

지어낸 자료가 아니라 저작권이 끝난 공개 자료입니다. PRD.md 4-3 완료 기준의 시험 자료 4개 가운데 첫 번째입니다.

- **원문:** Robert Falcon Scott, *Scott's Last Expedition*, Volume I. 글은 Project Gutenberg eBook 11579의 본문에서 가져왔습니다. https://www.gutenberg.org/ebooks/11579
- **쓴 범위:** I장과 II장(1910년 11월 26일 ~ 12월 30일). 앞뒤의 안내문과 목차, III장부터는 넣지 않았습니다. 줄바꿈 방식(CRLF → LF)만 바꾸고 글은 고치지 않았습니다. 원문의 날짜 오류와 스캔 오류(`December ll`)도 그대로입니다.

| 파일 | 내용 |
|---|---|
| `diary.txt` | 원문 |
| `criteria.json` | 시험용 분류 기준. 이름 목록은 비어 있습니다. 도구를 돌리려고 `confirmed`를 `true`로 두었을 뿐 사용자가 확인한 기준이 아닙니다. `startDate`의 1910년은 원문의 "December 28, 1910"에서 가져왔습니다 |
| `draft.json` | AI(Claude)가 `bundle/RULES.md`대로 만든 묶음 초안. 사람이 확인하지 않았습니다 |

```
node trace/run.mjs trace/samples/scott-diary/diary.txt --out 목록.json
node trace/bundle.mjs build 목록.json --criteria trace/samples/scott-diary/criteria.json --draft trace/samples/scott-diary/draft.json --out 묶음.json
node trace/bundle.mjs sheet 묶음.json --out 묶음-sheet.json
```
